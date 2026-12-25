-- website-functions.sql — the only questions the website may ask the library.
--
-- Run once in the database `library`, as its superuser, in one transaction:
--   psql -d library -v ON_ERROR_STOP=1 --single-transaction -f website-functions.sql
-- It can be run again at any time; it replaces only its own functions in the schema `website`.
-- It never writes to the schema `library`, and no function here can write anything.
--
-- Three roles, each with less than the one before:
--   website_reader  cannot log in. Owns the functions, may read the tables of `library`.
--   website_door    the login of the small web service. May run these functions, and nothing else:
--                   it cannot even read a table directly.
--   everyone else   nothing.
--
-- The web service answers  POST <address>/<function>  with the arguments as JSON and gives the rows back as
-- a JSON array. `which` is always 'prabhupada' (only pieces in which
-- Srila Prabhupada himself writes or speaks) or 'acharyas' (the books of the previous acaryas).
--
-- `only_from` (the last argument of the three searches) keeps a search inside chosen sources of that shelf. A source is
-- 'book id|kind|writer', built from a row of read_shelf(); the writer is empty when the library has none.
-- Left out or null: the whole shelf, exactly as before.

do $$ begin
  if not exists (select from pg_roles where rolname = 'website_reader') then
    create role website_reader nologin nosuperuser nocreatedb nocreaterole noinherit noreplication;
  end if;
  if not exists (select from pg_roles where rolname = 'website_door') then
    create role website_door login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 20;
  end if;
end $$;
alter role website_door set default_transaction_read_only = on;
alter role website_door set statement_timeout = '10s';
alter role website_door set temp_file_limit = '1GB';

create schema if not exists website;
do $$ declare f text; begin                              -- run again: only the functions that this file makes are made new
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'website'
    and p.proname in ('scope', 'is_small', 'read_shelf', 'search_meaning', 'search_words', 'search_tags', 'read_pieces', 'find_verse', 'find_commentaries',
      'read_verse', 'read_tags', 'health') loop
    execute format('drop function %s', f);
  end loop;
end $$;
revoke all on schema website from public;
grant usage on schema website, library to website_reader;
grant select on library.books, library.parts, library.verses, library.texts, library.search, library.words, library.tag_list to website_reader;
do $$ begin execute format('grant connect on database %I to website_door', current_database()); end $$;
grant usage on schema website to website_door;

-- ---- which part of the library
-- The condition as text. With only_from it also asks for one of those sources, given to the query as $9, and names the
-- books, given as $8, because the table has an index on them.
create function website.scope(which text, only_from text[] default null) returns text
language plpgsql immutable set search_path = pg_catalog as $f$
declare shelf text;
begin
  if which = 'prabhupada' then shelf := 's.searched and s.collection = ''prabhupada'' and s.has_prabhupada';
  elsif which = 'acharyas' then shelf := 's.searched and s.collection = ''acharyas''';
  else raise exception 'which must be prabhupada or acharyas' using errcode = '22023'; end if;
  if only_from is null then return shelf; end if;
  if cardinality(only_from) not between 1 and 1000 then raise exception 'only_from: 1 to 1000 sources' using errcode = '22023'; end if;
  return shelf || ' and s.book_id = any ($8) and s.book_id || ''|'' || s.kind || ''|'' || coalesce(s.writer, '''') = any ($9)';
end $f$;

-- Few pieces are compared one by one, which is exact and quick. The two search indexes know only the whole shelf: asked for a
-- small book they would give up long before they reach it.
create function website.is_small(which text, books text[], only_from text[], most integer) returns boolean
language plpgsql stable security definer
set search_path = library, public, pg_temp
as $f$
declare n integer;
begin
  if only_from is null then return false; end if;
  execute format('select count(*) from (select from library.search s where %s limit $1) x', website.scope(which, only_from))
    into n using most, null, null, null, null, null, null, books, only_from;
  return n < most;
end $f$;

-- ---- 1. the search by meaning
-- vectors: one or more question vectors, each written as '[0.1,0.2,...]' with 1024 numbers.
-- Gives for each question (1, 2, ...) the nearest pieces; points = cosine similarity.
create function website.search_meaning(vectors text[], which text default 'prabhupada', how_many integer default 100, only_from text[] default null)
returns table (question integer, id text, points real)
language plpgsql stable security definer
set search_path = library, public, pg_temp
set hnsw.ef_search = '400'
set hnsw.iterative_scan = 'relaxed_order'
set enable_sort = off  -- for a large choice of books: take the index (0.05 s), do not compare and sort every piece (1 s)
set jit = off  -- a small choice must sort all the same; compiling that plan first would cost 0.1 s for each vector
as $f$
declare v text; k integer := 0; ask text; books text[] := array(select distinct split_part(x, '|', 1) from unnest(only_from) x);
begin
  if cardinality(vectors) > 4 then raise exception 'at most 4 vectors' using errcode = '22023'; end if;
  ask := case when website.is_small(which, books, only_from, 20000)
    then 'with near as materialized (select s.id, s.embedding <=> $1 as far from library.search s where %s)
      select $3, near.id, (1 - near.far)::real from near order by near.far limit $2'
    else 'select $3, s.id, (1 - (s.embedding <=> $1))::real from library.search s where %s order by s.embedding <=> $1 limit $2' end;
  foreach v in array vectors loop
    k := k + 1;
    return query execute format(ask, website.scope(which, only_from))
      using v::halfvec(1024), least(greatest(how_many, 1), 300), k, null, null, null, null, books, only_from;
  end loop;
end $f$;

-- ---- 2. the search by words
-- questions: the visitor's own words, and the corrected question when there is one.
-- library.find_words turns each word into the one form that is searched (Krishna, Krsna -> krsna; bhav -> bhava).
create function website.search_words(questions text[], which text default 'prabhupada', how_many integer default 100, only_from text[] default null)
returns table (question integer, id text, points real)
language plpgsql stable security definer
set search_path = library, public, pg_temp
as $f$
declare q text; asked text; k integer := 0; n integer := least(greatest(how_many, 1), 300); idx text := 'library.search_words_' || which;
  ask text; books text[] := array(select distinct split_part(x, '|', 1) from unnest(only_from) x);
begin
  if cardinality(questions) > 4 then raise exception 'at most 4 questions' using errcode = '22023'; end if;
  if website.is_small(which, books, only_from, 5000) then
    ask := 'with mine as materialized (select s.id, (-(s.find_text <@> to_bm25query($1, %L)))::real as points from library.search s where %s)
      select $4, mine.id, mine.points from mine where mine.points > 0 order by mine.points desc, mine.id limit $3';
  end if;
  foreach q in array questions loop
    k := k + 1;
    asked := library.find_words(left(q, 2000));
    continue when asked = '';
    if ask is not null then
      return query execute format(ask, idx, website.scope(which, only_from)) using asked, 2 * n, n, k, null, null, null, books, only_from;
      continue;
    end if;
    -- more than asked for, then the filter, because the word index knows only the collection
    return query execute format(
      'select $4, x.id, x.points from (select s.*, (-(s.find_text <@> to_bm25query($1, %L)))::real as points from library.search s
         where s.searched and s.collection = %L order by s.find_text <@> to_bm25query($1, %L) limit $2) s
         cross join lateral (select s.id, s.points) x where %s and x.points > 0 order by x.points desc limit $3',
      idx, which, idx, website.scope(which, only_from)) using asked, case when only_from is null then 2 * n else 20 * n end, n, k, null, null, null, books, only_from;
  end loop;
end $f$;

-- ---- 3. the search by tags
-- understanding, practice: ids from library.tag_list, the best first. A tag never hides a piece; it only brings pieces in.
-- vector: the question again, so that among thousands of pieces with the same tag the nearest come first (may be null).
-- points = similarity + tag_worth for each tag that fits (half as much again when it is the main tag of the piece).
--
-- Two ways to the same list, because broad tags stand on tens of thousands of pieces. Reading all of those took up to three
-- seconds. So: many pieces with these tags -> the search index gives the nearest ones that carry a tag, and only they are
-- weighed; few -> every one of them is weighed, which is exact and quick.
create function website.search_tags(understanding text[] default '{}', practice text[] default '{}', vector text default null,
  which text default 'prabhupada', how_many integer default 100, tag_worth real default 0.05, only_from text[] default null)
returns table (id text, points real, tags integer)
language plpgsql stable security definer
set search_path = library, public, pg_temp
set hnsw.ef_search = '400'
set hnsw.iterative_scan = 'relaxed_order'
set hnsw.max_scan_tuples = '20000'
set enable_sort = on  -- switched off below for one of the two ways; named here, so that it is put back at the end
set jit = off
as $f$
declare books text[] := array(select distinct split_part(x, '|', 1) from unnest(only_from) x);
  few constant integer := 2000; nearest constant integer := 800; n integer; carries text; hits text;
begin
  if cardinality(understanding) + cardinality(practice) = 0 then return; end if;
  if cardinality(understanding) + cardinality(practice) > 20 then raise exception 'at most 20 tags' using errcode = '22023'; end if;
  carries := website.scope(which, only_from) || ' and (s.understanding_tags && $1 or s.practice_tags && $2)';
  if vector is not null then
    execute format('select count(*) from (select from library.search s where %s limit $3) x', carries)
      into n using understanding, practice, few, null, null, null, null, books, only_from;
  end if;
  if n = few then
    perform set_config('enable_sort', 'off', true);  -- take the index (as in search_meaning)
    hits := format('select s.id, s.understanding_tags as u, s.practice_tags as p, 1 - (s.embedding <=> $3) as near from library.search s
      where %s order by s.embedding <=> $3 limit %s', carries, nearest);
  else
    hits := format('select s.id, s.understanding_tags as u, s.practice_tags as p, coalesce(1 - (s.embedding <=> $3), 0) as near from library.search s
      where %s', carries);
  end if;
  return query execute format($q$
    with asked as materialized (
      select 'u' as side, t.tag, 1 - 0.1 * (t.n - 1) as worth from unnest($1) with ordinality t(tag, n)
      union all select 'p', t.tag, 1 - 0.1 * (t.n - 1) from unnest($2) with ordinality t(tag, n)),
    hits as materialized (%s)
    select h.id, (h.near + $5 * sum(a.worth * case when a.tag = case a.side when 'u' then h.u[1] else h.p[1] end then 1.5 else 1 end))::real as points,
      count(*)::integer
    from hits h join asked a on a.tag = any (case a.side when 'u' then h.u else h.p end)
    group by h.id, h.near order by points desc, h.id limit $4 $q$, hits)
  using understanding, practice, vector::halfvec(1024), least(greatest(how_many, 1), 300), tag_worth, null, null, books, only_from;
end $f$;

-- ---- 4. read the pieces that were found, always fresh from their source rows
-- body is the piece itself; paragraphs are the printed paragraphs it was cut from, with speaker and exact link, so that the
-- website can check that every word it shows stands in the book. with_purports: also the whole purport of each verse whose translation
-- is asked for (only from Srila Prabhupada's shelf, where a verse has one purport).
create function website.read_pieces(ids text[], with_purports boolean default false)
returns table (id text, kind text, writer text, collection text, has_prabhupada boolean, piece integer, "position" integer, body text, search_text text,
  understanding_tags text[], practice_tags text[], text_id text, verse_id text, chapter_id text, canto_id text, book_id text,
  book_title text, book_author text, book_translator text, book_link text,
  cite text, verse_label text, verse_number text, sanskrit text, transliteration text, script text, synonyms text, translation text, translator text, verse_link text,
  part_kind text, part_number text, part_title text, part_label text, part_date text, part_place text, part_sent_to text, part_link text,
  canto_title text, canto_label text, paragraphs jsonb, purport jsonb)
language plpgsql stable security definer
set search_path = library, public, pg_temp
as $f$
begin
  if cardinality(ids) > 300 then raise exception 'at most 300 ids' using errcode = '22023'; end if;
  return query
    select s.id, s.kind, s.writer, s.collection, s.has_prabhupada, s.piece, s.position, s.body, s.search_text,
      s.understanding_tags, s.practice_tags, s.text_id, s.verse_id, s.chapter_id, s.canto_id, s.book_id,
      b.title, b.author, b.translator, b.link,
      v.cite, v.label, v.number, v.sanskrit, v.transliteration, v.script, v.synonyms, v.translation, v.translator, v.link,
      p.kind, p.number, p.title, p.label, p.date, p.place, p.sent_to, p.link,
      c.title, c.label,
      coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'speaker', t.speaker, 'speaker_from', t.speaker_from,
          'by_prabhupada', t.by_prabhupada, 'role', t.role, 'heading', t.heading, 'link', t.link) order by i.n)
        from unnest(s.paragraph_ids) with ordinality i(id, n) join library.texts t on t.id = i.id), '[]'::jsonb),
      case when with_purports and s.kind = 'translation' and s.collection = 'prabhupada' then
        (select jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'writer', t.writer, 'role', t.role, 'link', t.link) order by t.position, t.text_id, t.n)
        from library.texts t where t.verse_id = s.verse_id and t.kind = 'purport' and t.body is not null) end
    from unnest(ids) with ordinality a(id, n)
    join library.search s on s.id = a.id
    join library.books b on b.id = s.book_id
    left join library.verses v on v.id = s.verse_id
    left join library.parts p on p.id = coalesce(s.chapter_id, s.canto_id)
    left join library.parts c on c.id = s.canto_id and s.chapter_id is not null
    where s.searched and s.collection in ('prabhupada', 'acharyas')
    order by a.n;
end $f$;

-- ---- 5. a verse that the visitor names: BG 2.13 -> ('bg/2', '13'), SB 1.2.6 -> ('sb/1/2', '6'), CC Madhya 8.128 -> ('cc/madhya/8', '128'), ISO 1 -> ('iso', '1')
-- Also finds the verse inside a printed group (BG 1.16-18). Gives the ids of its translation pieces.
create function website.find_verse(place text, verse text)
returns table (id text, verse_id text)
language sql stable security definer
set search_path = library, public, pg_temp
as $f$
  select s.id, v.id from library.verses v join library.search s on s.verse_id = v.id and s.kind = 'translation' and s.searched
  where (v.chapter_id = place or v.canto_id = place and v.chapter_id is null or v.book_id = place and v.chapter_id is null) and verse = any (v.numbers)
  order by v.position, s.piece limit 6
$f$;

-- The commentaries of the previous acaryas on a verse that the visitor names: BG 2.13 -> ('{bg-visvanatha/2,bg-baladeva/2,...}', '13').
-- places: the chapter in each of their editions, or the book when it has no chapters. Gives the pieces, edition by edition.
create function website.find_commentaries(places text[], verse text)
returns table (id text, book_id text, verse_id text)
language plpgsql stable security definer
set search_path = library, public, pg_temp
as $f$
begin
  if cardinality(places) > 50 then raise exception 'at most 50 places' using errcode = '22023'; end if;
  return query select s.id, s.book_id, v.id from library.verses v
    join library.search s on s.verse_id = v.id and s.kind in ('purport', 'commentary') and s.searched and s.collection = 'acharyas'
    where (v.chapter_id = any (places) or v.chapter_id is null and v.book_id = any (places)) and find_commentaries.verse = any (v.numbers)
    order by array_position(places, coalesce(v.chapter_id, v.book_id)), v.position, s.position, s.text_id, s.piece limit 60;
end $f$;

-- ---- 6. one verse with everything around it, for the page of a single verse
create function website.read_verse(asked text)
returns table (id text, book_id text, book_title text, collection text, cite text, label text, number text, sanskrit text, transliteration text, script text,
  synonyms text, translation text, translator text, link text, chapter_id text, chapter_number text, chapter_title text, chapter_label text,
  canto_id text, canto_number text, canto_title text, canto_label text, texts jsonb, previous_id text, next_id text)
language sql stable security definer
set search_path = library, public, pg_temp
as $f$
  select v.id, v.book_id, b.title, b.collection, v.cite, v.label, v.number, v.sanskrit, v.transliteration, v.script,
    v.synonyms, v.translation, v.translator, v.link, p.id, p.number, p.title, p.label, c.id, c.number, c.title, c.label,
    coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'text_id', t.text_id, 'kind', t.kind, 'writer', t.writer, 'role', t.role, 'body', t.body, 'link', t.link)
      order by t.position, t.text_id, t.n) from library.texts t where t.verse_id = v.id and t.body is not null), '[]'::jsonb),
    (select x.id from library.verses x where x.book_id = v.book_id and x.chapter_id is not distinct from v.chapter_id and x.position < v.position order by x.position desc limit 1),
    (select x.id from library.verses x where x.book_id = v.book_id and x.chapter_id is not distinct from v.chapter_id and x.position > v.position order by x.position limit 1)
  from library.verses v join library.books b on b.id = v.book_id
  left join library.parts p on p.id = v.chapter_id left join library.parts c on c.id = v.canto_id
  where v.id = asked and b.collection in ('prabhupada', 'acharyas')
$f$;

-- ---- 7. the list of tags, for the step that picks tags for a question
create function website.read_tags()
returns table (id text, side text, "position" integer, label text, name text, meaning text, not_for text)
language sql stable security definer
set search_path = library, public, pg_temp
as $f$ select t.id, t.side, t.position, t.label, t.name, t.meaning, t.not_for from library.tag_list t order by t.side, t.position $f$;

-- ---- 8. what stands on a shelf: for each book, each kind of text and each writer, how many pieces are searched.
-- The website makes its list of acaryas and books from it, and the sources that a search is kept to (only_from).
create function website.read_shelf(which text default 'acharyas')
returns table (book_id text, title text, author text, translator text, kind text, writer text, pieces bigint)
language plpgsql stable security definer
set search_path = library, public, pg_temp
as $f$
begin
  return query execute format(
    'select b.id, b.title, b.author, b.translator, x.kind, x.writer, x.pieces
     from (select s.book_id, s.kind, coalesce(s.writer, '''') as writer, count(*) as pieces from library.search s where %s group by 1, 2, 3) x
     join library.books b on b.id = x.book_id order by b.id, x.kind, x.writer', website.scope(which));
end $f$;

-- ---- 9. is everything there?
create function website.health()
returns table (pieces_prabhupada bigint, pieces_acharyas bigint, without_vector bigint, tags bigint, words bigint)
language sql stable security definer
set search_path = library, public, pg_temp
as $f$
  select (select count(*) from library.search s where s.searched and s.collection = 'prabhupada' and s.has_prabhupada),
    (select count(*) from library.search s where s.searched and s.collection = 'acharyas'),
    (select count(*) from library.search s where s.searched and s.embedding is null),
    (select count(*) from library.tag_list), (select count(*) from library.words)
$f$;

-- ---- who may do what
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'website' loop
    execute format('revoke all on function %s from public', f);
    execute format('alter function %s owner to website_reader', f);
    execute format('grant execute on function %s to website_door', f);
  end loop;
end $$;
revoke execute on function website.scope(text, text[]), website.is_small(text, text[], text[], integer) from website_door;
