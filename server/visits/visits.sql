-- visits.sql — what the website keeps: visits, questions, and the exact answers.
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
-- NOT KEPT: names, e-mail addresses, internet addresses (IP), the browser's own description. `who` is a mark made from the
-- address and a secret that is thrown away every night (visits.py), so it says "the same visitor, this same day" and
-- nothing more. Days are counted in German time.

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
do $$ begin
  execute format('revoke all on database %I from public', current_database());
  execute format('grant connect on database %I to website_visits, visits_owner', current_database());   -- the owner: to ask for the size
end $$;
revoke all on schema public from public;
create schema if not exists visits authorization visits_owner;
alter default privileges for role visits_owner revoke execute on functions from public;
set role visits_owner;

-- ---- the tables

create table if not exists visits.visit (          -- one visitor on one day
  id bigint generated always as identity primary key,
  day date not null,
  who text not null,
  began timestamptz not null default now(),
  last timestamptz not null default now(),
  country text,                                    -- two letters
  device text,                                     -- "Phone · Android"
  came_from text,                                  -- the other website's name only: "google.com"
  own boolean not null default false,              -- the owner, signed in to the review page
  unique (day, who)
);
create index if not exists visit_began on visits.visit (began);

create table if not exists visits.page (           -- one page looked at
  id bigint generated always as identity primary key,
  visit bigint not null references visits.visit on delete cascade,
  at timestamptz not null default now(),
  page text not null
);
create index if not exists page_at on visits.page (at);
create index if not exists page_visit on visits.page (visit);

create table if not exists visits.question (       -- one search; id is the request id that stands under the answer
  id text primary key,
  visit bigint references visits.visit on delete set null,
  at timestamptz not null default now(),
  words text not null,                             -- exactly as typed
  corrected text,                                  -- the corrected spelling that was searched too
  topics jsonb not null default '[]',              -- [{"name": "The soul", "side": "understanding"}]
  filters jsonb                                    -- the filters of Advanced; null for a question asked in the box
);
create index if not exists question_at on visits.question (at desc, id desc);
create index if not exists question_visit on visits.question (visit);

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

create table if not exists visits.act (            -- what was done with an answer
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  question text not null,                          -- no reference: the browser may be quicker than the answer's own record
  shelf text not null check (shelf in ('prabhupada', 'dig', 'acharyas')),
  act text not null check (act in ('seen', 'reach', 'whole', 'read', 'open', 'copy')),
  nr integer                                       -- which passage, counted from 1; for 'reach' the furthest one that came onto the screen
);
create index if not exists act_question on visits.act (question);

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

-- The questions of a stretch of time. `mine` false leaves the owner's own out.
create or replace function visits.asked(since timestamptz, until timestamptz, mine boolean) returns setof visits.question
language sql stable set search_path = visits, pg_catalog as $f$
  select q.* from question q left join visit v on v.id = q.visit
  where q.at >= since and q.at < until and (mine or not coalesce(v.own, false));
$f$;

create or replace function visits.totals(since timestamptz, until timestamptz, mine boolean) returns jsonb
language sql stable set search_path = visits, pg_catalog as $f$
  with q as materialized (select id, filters from asked(since, until, mine)),
  got as materialized (select a.question, a.shelf, a.state, a.ms, a.state <> 'failed' and a.passages = 0 as nothing from answer a join q on q.id = a.question),
  v as (select id from visit where began >= since and began < until and (mine or not own))
  select jsonb_build_object(
    'visitors', (select count(*) from v),
    'pages', (select count(*) from page p join v on v.id = p.visit),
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
-- {"what": "page",   "who", "country", "device", "own", "page", "came_from"}
-- {"what": "act",    "who", …, "id", "shelf", "act", "nr"}
-- {"what": "answer", "who", …, "id", "words", "corrected", "topics", "filters", "shelf", "state", "code", "ms", "answer": the JSON the visitor got}
create or replace function visits.save(j jsonb) returns jsonb
language plpgsql volatile security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  what text := j ->> 'what';
  v bigint;
  a jsonb := case when jsonb_typeof(j -> 'answer') = 'object' then j -> 'answer' end;
begin
  if what is null or what not in ('page', 'act', 'answer') then raise exception 'what' using errcode = '22023'; end if;
  insert into visit (day, who, country, device, came_from, own)
    values ((now() at time zone 'Europe/Berlin')::date, j ->> 'who', j ->> 'country', j ->> 'device', j ->> 'came_from', coalesce((j ->> 'own')::boolean, false))
    on conflict (day, who) do update set last = now(), own = visit.own or excluded.own, came_from = coalesce(visit.came_from, excluded.came_from)
    returning id into v;

  if what = 'page' then
    insert into page (visit, page) values (v, j ->> 'page');
  elsif what = 'act' then
    insert into act (question, shelf, act, nr) values (j ->> 'id', j ->> 'shelf', j ->> 'act', (j ->> 'nr')::integer);
  else
    insert into question (id, visit, words, corrected, topics, filters)
      values (j ->> 'id', v, j ->> 'words', j ->> 'corrected', coalesce(nullif(j -> 'topics', 'null'), '[]'), nullif(j -> 'filters', 'null'))
      on conflict (id) do nothing;
    insert into answer (question, shelf, state, code, ms, passages, more, body, shown, others, choices)
      values (j ->> 'id', j ->> 'shelf', j ->> 'state', j ->> 'code', (j ->> 'ms')::integer,
        coalesce(jsonb_array_length(a -> 'passages'), 0), coalesce(jsonb_array_length(a -> 'additional'), 0),
        a - 'passages' - 'additional' - 'filters',
        case when a ? 'passages' then put_away(a -> 'passages') end,
        case when a ? 'additional' then put_away(a -> 'additional') end,
        case when a ? 'filters' then put_away(jsonb_build_array(a -> 'filters')) #>> '{0,h}' end)
      on conflict (question, shelf) do nothing;
  end if;
  return '{}';
end $f$;

-- ---- 2. what the review page reads

-- {"days": 30 or null for everything, "mine": true}
create or replace function visits.overview(j jsonb) returns jsonb
language plpgsql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
declare
  n integer := (j ->> 'days')::integer;
  mine boolean := coalesce((j ->> 'mine')::boolean, true);
  since timestamptz := case when n is null then coalesce((select min(began) from visit), now()) else day_start(n - 1) end;
  first_day date := (since at time zone 'Europe/Berlin')::date;
  out jsonb;
begin
  with q as materialized (select * from asked(since, 'infinity', mine)),
  v as materialized (select * from visit where began >= since and (mine or not own)),
  done as materialized (select distinct a.question, a.shelf, a.act, a.nr from act a join q on q.id = a.question),
  his as materialized (select a.* from answer a join q on q.id = a.question where a.shelf = 'prabhupada')
  select jsonb_build_object(
    'totals', totals(since, 'infinity', mine),
    'before', case when n is not null then totals(day_start(2 * n - 1), since, mine) end,
    'first', (select min(began) from visit),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date,
        'visitors', (select count(*) from v where v.day = d::date),
        'questions', (select count(*) from q where q.filters is null and (q.at at time zone 'Europe/Berlin')::date = d::date)) order by d)
      from generate_series(first_day::timestamp, (now() at time zone 'Europe/Berlin')::date::timestamp, interval '1 day') d),
    'hours', (select jsonb_agg((select count(*) from q where extract(hour from q.at at time zone 'Europe/Berlin') = h) order by h) from generate_series(0, 23) h),
    'asked', (select coalesce(jsonb_agg(x order by x.times desc, x.words), '[]') from (
        select max(words) as words, count(*) as times, (array_agg(id order by at desc))[1] as id from q where filters is null
        group by lower(regexp_replace(regexp_replace(words, '\s+', ' ', 'g'), '[\s?!.,]+$', '')) order by 2 desc, 1 limit 15) x),
    'topics', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select t ->> 'name' as name, count(*) as times from q, jsonb_array_elements(q.topics) t where filters is null group by 1 order by 2 desc, 1 limit 15) x),
    'countries', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select coalesce(country, '') as name, count(*) as times from v group by 1 order by 2 desc, 1 limit 12) x),
    'devices', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select coalesce(device, '') as name, count(*) as times from v group by 1 order by 2 desc, 1 limit 12) x),
    'came_from', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select coalesce(came_from, '') as name, count(*) as times from v group by 1 order by 2 desc, 1 limit 12) x),
    'pages', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select p.page as name, count(*) as times from page p join v on v.id = p.visit group by 1 order by 2 desc, 1 limit 12) x),
    'steps', jsonb_build_object(
        'seen', (select count(distinct question) from done where shelf = 'prabhupada' and act = 'seen'),
        'whole', (select count(distinct question) from done where shelf = 'prabhupada' and act = 'whole'),
        'reach', (select round(percentile_cont(0.5) within group (order by far)) from (select max(nr) as far from done where shelf = 'prabhupada' and act = 'reach' group by question) x),
        'read', (select count(distinct question) from done where act = 'read'),
        'dig', (select count(distinct question) from done where shelf = 'dig' and act = 'seen'),
        'acharyas', (select count(distinct question) from done where shelf = 'acharyas' and act = 'seen'),
        'open', (select count(distinct question) from done where act = 'open'),
        'copy', (select count(distinct question) from done where act = 'copy')),
    'books', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select coalesce(p.body ->> 'book', case p.body ->> 'type' when 'lecture' then 'Talks and conversations' when 'letter' then 'Letters' else p.body ->> 'type' end) as name,
          count(*) as times
        from his, jsonb_array_elements(his.shown) s join piece p on p.mark = s ->> 'h' group by 1 order by 2 desc, 1 limit 12) x),
    'opened', (select coalesce(jsonb_agg(x order by x.times desc, x.name), '[]') from (
        select label(p.body) as name, count(*) as times
        from done d join answer a on a.question = d.question and a.shelf = case d.shelf when 'acharyas' then 'acharyas' else 'prabhupada' end
        join piece p on p.mark = (case d.shelf when 'dig' then a.others else a.shown end) -> (d.nr - 1) ->> 'h'
        where d.act in ('open', 'copy') and d.nr > 0 group by 1 order by 2 desc, 1 limit 12) x)
  ) into out;
  return out;
end $f$;

-- One row of the list, and of the download.
create or replace function visits.row_of(q visits.question) returns jsonb
language sql stable set search_path = visits, pg_catalog as $f$
  select jsonb_build_object('id', q.id, 'at', q.at, 'words', q.words, 'corrected', q.corrected, 'topics', q.topics, 'filters', q.filters,
    'country', v.country, 'device', v.device, 'own', coalesce(v.own, false),
    'answers', (select coalesce(jsonb_object_agg(a.shelf, jsonb_build_object('state', a.state, 'code', a.code, 'ms', a.ms, 'passages', a.passages, 'more', a.more,
        'seen', exists (select from act x where x.question = q.id and x.shelf = a.shelf and x.act = 'seen'),
        'reach', (select max(x.nr) from act x where x.question = q.id and x.shelf = a.shelf and x.act = 'reach'),
        'mark', r.mark, 'note', r.note, 'unfit', r.unfit)), '{}')
      from answer a left join review r on r.question = a.question and r.shelf = a.shelf where a.question = q.id))
  from (select 1) one left join visit v on v.id = q.visit;
$f$;

-- {"days", "mine", "find": words, "only": "open" | "good" | "partly" | "wrong" | "trouble", "before": {"at", "id"}}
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
    select q as r, row_number() over (order by q.at desc, q.id desc) as k from asked(since, 'infinity', coalesce((j ->> 'mine')::boolean, true)) q
    where (q.at, q.id) < (before_at, before_id) and (q.words ilike find or q.corrected ilike find)
      and case
        when only_these = 'open' then not exists (select from review r where r.question = q.id and r.mark is not null)
        when only_these in ('good', 'partly', 'wrong') then exists (select from review r where r.question = q.id and r.mark = only_these)
        when only_these = 'trouble' then exists (select from answer a where a.question = q.id and (a.state <> 'ok' or a.passages = 0))
        else true end
    order by k limit 41)
  select jsonb_build_object('rows', coalesce(jsonb_agg(row_of(r) order by k) filter (where k <= 40), '[]'), 'more', count(*) > 40) into out from rows;
  return out;
end $f$;

-- {"id"}: one question with its exact answers, as the visitor got them, and what was done with them
create or replace function visits.one(j jsonb) returns jsonb
language sql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
  select row_of(q) || jsonb_build_object(
    'came_from', v.came_from, 'visit_began', v.began,
    'exact', (select coalesce(jsonb_object_agg(a.shelf, a.body
        || case when a.shown is null then '{}' else jsonb_build_object('passages', read_back(a.shown)) end
        || case when a.others is null then '{}' else jsonb_build_object('additional', read_back(a.others)) end
        || case when a.choices is null then '{}' else (select jsonb_build_object('filters', p.body) from piece p where p.mark = a.choices) end), '{}')
      from answer a where a.question = q.id and a.body is not null),
    'acts', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'shelf', a.shelf, 'act', a.act, 'nr', a.nr) order by a.at, a.id), '[]') from act a where a.question = q.id),
    'same_visitor', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'at', o.at, 'words', o.words) order by o.at), '[]')
      from question o where o.visit = q.visit and o.id <> q.id and o.filters is null))
  from question q left join visit v on v.id = q.visit where q.id = j ->> 'id';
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

-- {"days", "mine"}: the newest 20,000 questions for the download, each with the names of its passages
create or replace function visits.download(j jsonb) returns jsonb
language sql stable security definer set search_path = visits, pg_catalog, pg_temp as $f$
  select coalesce(jsonb_agg(row_of(q) || jsonb_build_object('day', to_char(q.at at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'),
      'names', (select coalesce(jsonb_object_agg(a.shelf, (select coalesce(jsonb_agg(label(p.body) order by n), '[]')
          from jsonb_array_elements(a.shown) with ordinality s(x, n) join piece p on p.mark = x ->> 'h')), '{}') from answer a where a.question = q.id and a.shown is not null),
      'acts', (select coalesce(jsonb_agg(distinct a.shelf || ':' || a.act), '[]') from act a where a.question = q.id)) order by q.at desc), '[]')
  from (select * from asked(case when j ->> 'days' is null then '-infinity' else day_start((j ->> 'days')::integer - 1) end, 'infinity',
      coalesce((j ->> 'mine')::boolean, true)) order by at desc limit 20000) q;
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
  delete from visit where last < too_old;
  delete from act a where a.at < now() - interval '1 day' and not exists (select from question q where q.id = a.question);
  delete from signed_in where last < now() - interval '90 days';
  return to_jsonb(pg_database_size(current_database()));
end $f$;

reset role;
grant usage on schema visits to website_visits;
revoke all on all functions in schema visits from public;
grant execute on function visits.save(jsonb), visits.overview(jsonb), visits.questions(jsonb), visits.one(jsonb), visits.judge(jsonb), visits.download(jsonb),
  visits.sign_in(jsonb), visits.known(jsonb), visits.sign_out(jsonb), visits.tidy(jsonb) to website_visits;
