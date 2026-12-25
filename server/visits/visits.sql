-- visits.sql — what the website keeps: how often it is opened, the questions, and the exact answers.
--
-- It lives in a database of its own, `visits`, on the same server as the library. Nothing here can reach the books:
-- PostgreSQL never lets one database read or change another, and the login below has no rights in `library`.
--
-- Run in the database `visits`, as its superuser, in one transaction (server_visits.sh does it):
--   psql -d visits -v ON_ERROR_STOP=1 --single-transaction -f visits.sql
-- It can be run again at any time: the tables and what stands in them stay, only the functions are made new.
--
-- Two roles:
--   visits_owner    cannot log in. Owns the tables and the functions.
--   website_visits  the login of the small web service (visits.py). May run the functions at the foot of this file and
--                   nothing else: it cannot read or change a table directly.
--
-- NOTHING ABOUT WHO: no name, no internet address, no country, no device, no mark of a visitor, and nothing that would tie two
-- questions together. Visits are one number for each day. Days are counted in German time.

do $$ begin
  if not exists (select from pg_roles where rolname = 'visits_owner') then
    create role visits_owner nologin nosuperuser nocreatedb nocreaterole noinherit noreplication;
  end if;
  if not exists (select from pg_roles where rolname = 'website_visits') then
    create role website_visits login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 10;
  end if;
end $$;
alter role website_visits set statement_timeout = '15s';
alter role website_visits set temp_file_limit = '1GB';
-- no question and no answer in the server's log: not with a slow statement, not with an error
alter role website_visits set log_parameter_max_length = 0;
alter role website_visits set log_error_verbosity = 'terse';
do $$ begin
  execute format('revoke all on database %I from public', current_database());
  execute format('grant connect on database %I to website_visits, visits_owner', current_database());   -- the owner: to ask for the size
end $$;
revoke all on schema public from public;
create schema if not exists visits authorization visits_owner;
alter default privileges for role visits_owner revoke execute on functions from public;
set role visits_owner;

-- ---- the tables

create table if not exists visits.daily (          -- how often the website was opened on a day
  day date primary key,
  visits integer not null
);

create table if not exists visits.question (       -- one search; id is the request id that stands under the answer
  id text primary key,
  at timestamptz not null default now(),
  words text not null,                             -- exactly as typed
  corrected text,                                  -- the corrected spelling that was searched too
  topics jsonb not null default '[]',              -- [{"name": "The soul", "side": "understanding"}]
  filters jsonb                                    -- the filters of Advanced; null for a question asked in the box
);
create index if not exists question_at on visits.question (at desc, id desc);

create table if not exists visits.piece (          -- one passage exactly as it was shown; kept once, however often it is shown
  mark text primary key,
  body jsonb not null
);

create table if not exists visits.answer (         -- the exact answer: `body`, with its passages in their order in `shown` and `others`
  question text not null references visits.question on delete cascade,
  shelf text not null check (shelf in ('prabhupada', 'acharyas')),
  at timestamptz not null default now(),
  state text not null check (state in ('ok', 'missing', 'failed')),   -- missing: a step of the search was missing
  code text,                                       -- the short code of a failure
  ms integer,
  passages integer not null default 0,
  more integer not null default 0,                 -- lines of Dig Deeper
  body jsonb,
  shown jsonb,                                     -- [{"h": mark, "s": the ranking's points}]
  others jsonb,                                    -- the same for Dig Deeper
  choices text,                                    -- the mark of the list of filters (Advanced)
  primary key (question, shelf)
);

create table if not exists visits.review (         -- the owner's judgement of an answer
  question text not null references visits.question on delete cascade,
  shelf text not null check (shelf in ('prabhupada', 'acharyas')),
  at timestamptz not null default now(),
  mark text check (mark in ('good', 'partly', 'wrong')),
  note text not null default '',
  unfit integer[] not null default '{}',           -- passages that do not fit the question, counted from 1
  primary key (question, shelf)
);

create table if not exists visits.signed_in (      -- devices signed in to the review page; only the sha256 of each token
  token text primary key,
  began timestamptz not null default now(),
  last timestamptz not null default now()
);

-- ---- helpers (nobody else may run them)

create or replace function visits.day_start(back integer) returns timestamptz
language sql stable set search_path = pg_catalog as $f$
  select ((now() at time zone 'Europe/Berlin')::date - back)::timestamp at time zone 'Europe/Berlin';
$f$;

-- Keeps every passage once, and gives back the list of their marks. The points of the ranking belong to the answer.
create or replace function visits.put_away(list jsonb) returns jsonb
language sql volatile set search_path = visits, pg_catalog as $f$
  with each as (
    select n, x ? 'rerankScore' as has, x -> 'rerankScore' as points, x - 'rerankScore' as body
    from jsonb_array_elements(list) with ordinality t(x, n)),
  marked as (select *, left(encode(sha256(convert_to(body::text, 'UTF8')), 'hex'), 32) as mark from each),
  kept as (insert into piece (mark, body) select distinct on (mark) mark, body from marked order by mark on conflict do nothing)
  select coalesce(jsonb_agg(jsonb_build_object('h', mark) || case when has then jsonb_build_object('s', points) else '{}' end order by n), '[]')
  from marked;
$f$;

create or replace function visits.read_back(list jsonb) returns jsonb
language sql stable set search_path = visits, pg_catalog as $f$
  select coalesce(jsonb_agg(p.body || case when x ? 's' then jsonb_build_object('rerankScore', x -> 's') else '{}' end order by n), '[]')
  from jsonb_array_elements(list) with ordinality t(x, n) join piece p on p.mark = x ->> 'h';
$f$;

-- The name of a passage for a list: "Bhagavad-gītā 2.13 · Purport", or "Śrīla Jīva Gosvāmī, Commentary on …".
create or replace function visits.label(body jsonb) returns text
language sql immutable set search_path = pg_catalog as $f$
  select coalesce(nullif(body ->> 'label', ''), nullif(body ->> 'reference', ''),
    concat(body ->> 'acharya', ', ', body #>> '{place,title}', body #>> '{place,after}'));
$f$;

create or replace function visits.totals(since timestamptz, until timestamptz) returns jsonb
language sql stable set search_path = visits, pg_catalog as $f$
  with q as materialized (select id, filters from question where at >= since and at < until),
  got as materialized (select a.question, a.shelf, a.state, a.ms, a.state <> 'failed' and a.passages = 0 as nothing from answer a join q on q.id = a.question)
  select jsonb_build_object(
    'visits', (select coalesce(sum(visits), 0) from daily where day >= (since at time zone 'Europe/Berlin')::date and day < (until at time zone 'Europe/Berlin')::date),
    'questions', (select count(*) from q where filters is null),
    'filtered', (select count(*) from q where filters is not null),
    'trouble', (select count(distinct question) from got where state <> 'ok' or nothing),
    'failed', (select count(distinct question) from got where state = 'failed'),
    'missing', (select count(distinct question) from got where state = 'missing'),
    'nothing', (select count(distinct question) from got where nothing),
    'median_ms', (select round(percentile_cont(0.5) within group (order by ms)) from got where shelf = 'prabhupada' and state <> 'failed'),
    'reviewed', (select count(distinct r.question) from review r join q on q.id = r.question where r.mark is not null),
    'good', (select count(*) from review r join q on q.id = r.question where r.mark = 'good'),
    'partly', (select count(*) from review r join q on q.id = r.question where r.mark = 'partly'),
    'wrong', (select count(*) from review r join q on q.id = r.question where r.mark = 'wrong'));
$f$;

-- ---- 1. what the website writes
-- {"what": "visit"}: the website was opened; one more for today
-- {"what": "answer", "id", "words", "corrected", "topics", "filters", "shelf", "state", "code", "ms", "answer": the JSON the visitor got}
create or replace function visits.save(j jsonb) returns jsonb
language plpgsql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  what text := j ->> 'what';
  a jsonb := case when jsonb_typeof(j -> 'answer') = 'object' then j -> 'answer' end;
begin
  if what = 'visit' then
    insert into daily (day, visits) values ((now() at time zone 'Europe/Berlin')::date, 1) on conflict (day) do update set visits = daily.visits + 1;
  elsif what = 'answer' then
    insert into question (id, words, corrected, topics, filters)
      values (j ->> 'id', j ->> 'words', j ->> 'corrected', coalesce(nullif(j -> 'topics', 'null'), '[]'), nullif(j -> 'filters', 'null'))
      on conflict (id) do nothing;
    insert into answer (question, shelf, state, code, ms, passages, more, body, shown, others, choices)
      values (j ->> 'id', j ->> 'shelf', j ->> 'state', j ->> 'code', (j ->> 'ms')::integer,
        coalesce(jsonb_array_length(a -> 'passages'), 0), coalesce(jsonb_array_length(a -> 'additional'), 0),
        a - 'passages' - 'additional' - 'filters',
        case when a ? 'passages' then put_away(a -> 'passages') end,
        case when a ? 'additional' then put_away(a -> 'additional') end,
        case when a ? 'filters' then put_away(jsonb_build_array(a -> 'filters')) #>> '{0,h}' end)
      on conflict (question, shelf) do nothing;
  else
    raise exception 'what' using errcode = '22023';
  end if;
  return '{}';
end $f$;

-- ---- 2. what the review page reads

-- {"days": 30, or null for everything}
create or replace function visits.overview(j jsonb) returns jsonb
language plpgsql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  n integer := (j ->> 'days')::integer;
  today date := (now() at time zone 'Europe/Berlin')::date;
  began date := (select least((select min(day) from daily), (select (min(at) at time zone 'Europe/Berlin')::date from question)));
  first_day date := case when n is null then coalesce(began, today) else today - (n - 1) end;
  since timestamptz := first_day::timestamp at time zone 'Europe/Berlin';
  out jsonb;
begin
  with q as materialized (select * from question where at >= since),
  his as materialized (select a.shown from answer a join q on q.id = a.question where a.shelf = 'prabhupada')
  select jsonb_build_object(
    'totals', totals(since, 'infinity'),
    'before', case when n is not null then totals(day_start(2 * n - 1), since) end,
    'first', began,
    'days', (select jsonb_agg(jsonb_build_object('day', d::date,
        'visits', coalesce((select o.visits from daily o where o.day = d::date), 0),
        'questions', (select count(*) from q where q.filters is null and (q.at at time zone 'Europe/Berlin')::date = d::date)) order by d)
      from generate_series(first_day::timestamp, today::timestamp, interval '1 day') d),
    'asked', (select coalesce(jsonb_agg(x order by x.times desc, x.words), '[]') from (
        select max(words) as words, count(*) as times, (array_agg(id order by at desc))[1] as id from q where filters is null
        group by lower(regexp_replace(regexp_replace(words, '\s+', ' ', 'g'), '[\s?!.,]+$', '')) order by 2 desc, 1 limit 15) x),
    'topics', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select t ->> 'name' as name, count(*) as times from q, jsonb_array_elements(q.topics) t where filters is null group by 1 order by 2 desc, 1 limit 15) x),
    'books', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select coalesce(p.body ->> 'book', case p.body ->> 'type' when 'lecture' then 'Talks and conversations' when 'letter' then 'Letters' else p.body ->> 'type' end) as name,
          count(*) as times
        from his, jsonb_array_elements(his.shown) s join piece p on p.mark = s ->> 'h' group by 1 order by 2 desc, 1 limit 12) x)
  ) into out;
  return out;
end $f$;

-- One row of the list, and of the download.
create or replace function visits.row_of(q visits.question) returns jsonb
language sql stable set search_path = visits, pg_catalog as $f$
  select jsonb_build_object('id', q.id, 'at', q.at, 'words', q.words, 'corrected', q.corrected, 'topics', q.topics, 'filters', q.filters,
    'answers', (select coalesce(jsonb_object_agg(a.shelf, jsonb_build_object('state', a.state, 'code', a.code, 'ms', a.ms, 'passages', a.passages, 'more', a.more,
        'mark', r.mark, 'note', r.note, 'unfit', r.unfit)), '{}')
      from answer a left join review r on r.question = a.question and r.shelf = a.shelf where a.question = q.id));
$f$;

-- {"days", "find": words, "only": "open" | "good" | "partly" | "wrong" | "trouble", "before": {"at", "id"}}
create or replace function visits.questions(j jsonb) returns jsonb
language plpgsql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  since timestamptz := case when j ->> 'days' is null then '-infinity' else day_start((j ->> 'days')::integer - 1) end;
  only_these text := j ->> 'only';
  find text := '%' || replace(replace(replace(coalesce(j ->> 'find', ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  before_at timestamptz := coalesce((j #>> '{before,at}')::timestamptz, 'infinity');
  before_id text := coalesce(j #>> '{before,id}', '');
  out jsonb;
begin
  with rows as (
    select q as r, row_number() over (order by q.at desc, q.id desc) as k from question q
    where q.at >= since and (q.at, q.id) < (before_at, before_id) and (q.words ilike find or q.corrected ilike find)
      and case
        when only_these = 'open' then not exists (select from review r where r.question = q.id and r.mark is not null)
        when only_these in ('good', 'partly', 'wrong') then exists (select from review r where r.question = q.id and r.mark = only_these)
        when only_these = 'trouble' then exists (select from answer a where a.question = q.id and (a.state <> 'ok' or a.passages = 0))
        else true end
    order by k limit 41)
  select jsonb_build_object('rows', coalesce(jsonb_agg(row_of(r) order by k) filter (where k <= 40), '[]'), 'more', count(*) > 40) into out from rows;
  return out;
end $f$;

-- {"id"}: one question with its exact answers, as the visitor got them
create or replace function visits.one(j jsonb) returns jsonb
language sql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
  select row_of(q) || jsonb_build_object(
    'exact', (select coalesce(jsonb_object_agg(a.shelf, a.body
        || case when a.shown is null then '{}' else jsonb_build_object('passages', read_back(a.shown)) end
        || case when a.others is null then '{}' else jsonb_build_object('additional', read_back(a.others)) end
        || case when a.choices is null then '{}' else (select jsonb_build_object('filters', p.body) from piece p where p.mark = a.choices) end), '{}')
      from answer a where a.question = q.id and a.body is not null))
  from question q where q.id = j ->> 'id';
$f$;

-- {"id", "shelf", "mark", "note", "unfit"}: the owner's judgement; an empty one is taken away
create or replace function visits.judge(j jsonb) returns jsonb
language plpgsql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  unfit_now integer[] := array(select distinct x::integer from jsonb_array_elements_text(coalesce(nullif(j -> 'unfit', 'null'), '[]')) x order by 1);
  note_now text := left(coalesce(j ->> 'note', ''), 4000);
begin
  if j ->> 'mark' is null and note_now = '' and unfit_now = '{}' then
    delete from review where question = j ->> 'id' and shelf = j ->> 'shelf';
  else
    insert into review (question, shelf, mark, note, unfit) values (j ->> 'id', j ->> 'shelf', j ->> 'mark', note_now, unfit_now)
      on conflict (question, shelf) do update set at = now(), mark = excluded.mark, note = excluded.note, unfit = excluded.unfit;
  end if;
  return '{}';
end $f$;

-- {"days"}: the newest 20,000 questions for the download, each with the names of its passages
create or replace function visits.download(j jsonb) returns jsonb
language sql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
  select coalesce(jsonb_agg(row_of(q) || jsonb_build_object('day', to_char(q.at at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'),
      'names', (select coalesce(jsonb_object_agg(a.shelf, (select coalesce(jsonb_agg(label(p.body) order by n), '[]')
          from jsonb_array_elements(a.shown) with ordinality s(x, n) join piece p on p.mark = x ->> 'h')), '{}') from answer a where a.question = q.id and a.shown is not null)) order by q.at desc), '[]')
  from (select * from question where at >= case when j ->> 'days' is null then '-infinity' else day_start((j ->> 'days')::integer - 1) end order by at desc limit 20000) q;
$f$;

-- ---- 3. signing in: visits.py checks the password and hands over the sha256 of a token

create or replace function visits.sign_in(j jsonb) returns jsonb
language sql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
  insert into signed_in (token) values (j ->> 'token') returning '{}'::jsonb;
$f$;

create or replace function visits.known(j jsonb) returns jsonb
language sql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
  with seen as (update signed_in set last = now() where token = j ->> 'token' and last > now() - interval '90 days' returning 1)
  select to_jsonb(exists (select from seen));
$f$;

-- {"token"}: this device; {} : every device
create or replace function visits.sign_out(j jsonb) returns jsonb
language sql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
  with gone as (delete from signed_in where not j ? 'token' or token = j ->> 'token' returning 1) select to_jsonb(count(*)) from gone;
$f$;

-- ---- 4. every hour: what is too old goes. {"months": 12}. Gives the size of the database in bytes.
create or replace function visits.tidy(j jsonb) returns jsonb
language plpgsql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare too_old timestamptz := now() - make_interval(months => greatest((j ->> 'months')::integer, 1));
begin
  delete from question where at < too_old;
  delete from daily where day < too_old::date;
  delete from signed_in where last < now() - interval '90 days';
  return to_jsonb(pg_database_size(current_database()));
end $f$;

reset role;
grant usage on schema visits to website_visits;
revoke all on all functions in schema visits from public;
grant execute on function visits.save(jsonb), visits.overview(jsonb), visits.questions(jsonb), visits.one(jsonb), visits.judge(jsonb), visits.download(jsonb),
  visits.sign_in(jsonb), visits.known(jsonb), visits.sign_out(jsonb), visits.tidy(jsonb) to website_visits;
