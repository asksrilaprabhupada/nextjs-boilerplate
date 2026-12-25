/**
 * library.ts — The library's functions, typed.
 *
 * One small wrapper for each function in `database/website-functions.sql`, and
 * the shape of the rows they return. Every wrapper is strict: a database error
 * throws (see rpc.ts), so no caller can mistake a failure for "nothing found".
 *
 * A PIECE is the unit of search: about 100 words, one or a few paragraphs of a
 * verse's purport, a chapter, a talk or a letter, or one whole translation. Its
 * id is a readable path such as `bg/2/13/purport/piece-1`.
 */
import { rpcOrThrow, type RpcCapableClient, type RpcContext } from "@/app/lib/search-v2/rpc";

/** Whose books are searched. The two shelves are never mixed in one search. */
export type Shelf = "prabhupada" | "acharyas";

/** One stored paragraph behind a piece. */
export interface PieceParagraph {
  id: string;
  body: string;
  speaker: string | null;
  /** "printed", "above" …; "unknown" and "the two sites differ" mean: not sure. */
  speaker_from: string | null;
  by_prabhupada: boolean;
  /** Set for what nobody spoke: notes, recordings, date codes, references. */
  role: string | null;
  heading: string | null;
  link: string | null;
}

export interface PurportParagraph {
  id: string;
  body: string;
  writer: string | null;
  role: string | null;
  link: string | null;
}

/** One row of `read_pieces`: a piece with everything needed to show and cite it. */
export interface Piece {
  id: string;
  kind: string;
  writer: string | null;
  collection: string;
  has_prabhupada: boolean;
  piece: number;
  body: string;
  search_text: string;
  understanding_tags: string[] | null;
  practice_tags: string[] | null;
  text_id: string | null;
  verse_id: string | null;
  chapter_id: string | null;
  canto_id: string | null;
  book_id: string;
  book_title: string | null;
  book_author: string | null;
  book_translator: string | null;
  book_link: string | null;
  cite: string | null;
  verse_label: string | null;
  verse_number: string | null;
  sanskrit: string | null;
  transliteration: string | null;
  script: string | null;
  synonyms: string | null;
  translation: string | null;
  translator: string | null;
  verse_link: string | null;
  part_kind: string | null;
  part_number: string | null;
  part_title: string | null;
  part_label: string | null;
  part_date: string | null;
  part_place: string | null;
  part_sent_to: string | null;
  part_link: string | null;
  canto_title: string | null;
  canto_label: string | null;
  paragraphs: PieceParagraph[] | null;
  purport: PurportParagraph[] | null;
}

/** A found piece: which question found it, and how strongly. */
interface FoundRow {
  question?: number;
  id: string;
  points: number;
}

export interface Tag {
  id: string;
  side: "understanding" | "practice";
  position: number;
  label: string | null;
  name: string;
  meaning: string | null;
  not_for: string | null;
}

/** One kind of text by one writer in one book, and how much of it is searched. */
export interface ShelfRow {
  book_id: string;
  title: string | null;
  author: string | null;
  translator: string | null;
  kind: string;
  /** "" when the library has no writer for it. */
  writer: string;
  pieces: number;
}

export interface LibraryHealth {
  pieces_prabhupada: number;
  pieces_acharyas: number;
  without_vector: number;
  tags: number;
  words: number;
}

/** `read_pieces` refuses more than this many ids in one call. */
export const READ_PIECES_MAX = 300;

/** Highest points first; equal points keep the database's order. */
function idsByPoints(rows: FoundRow[]): string[] {
  return [...rows]
    .sort((a, b) => Number(b.points) - Number(a.points))
    .map((row) => row.id);
}

/**
 * What part of the library is searched. `onlyFrom` keeps the search to some of
 * the shelf's sources ("book id|kind|writer", see acharyas.ts). It is sent only
 * when there is one, so the search of the whole shelf is asked for exactly as it
 * always was.
 */
export interface SearchScope {
  shelf: Shelf;
  onlyFrom?: string[];
}

const scopeArgs = ({ shelf, onlyFrom }: SearchScope) =>
  onlyFrom ? { which: shelf, only_from: onlyFrom } : { which: shelf };

/** Search by meaning: the pieces nearest to one question's vector. */
export async function searchMeaning(
  db: RpcCapableClient,
  vector: number[],
  scope: SearchScope,
  howMany: number,
  ctx: RpcContext,
): Promise<string[]> {
  return idsByPoints(await rpcOrThrow<FoundRow[]>(
    db,
    "search_meaning",
    { vectors: [vectorText(vector)], ...scopeArgs(scope), how_many: howMany },
    ctx,
  ));
}

/** Search by words. The question goes as typed: the library knows the spellings. */
export async function searchWords(
  db: RpcCapableClient,
  question: string,
  scope: SearchScope,
  howMany: number,
  ctx: RpcContext,
): Promise<string[]> {
  return idsByPoints(await rpcOrThrow<FoundRow[]>(
    db,
    "search_words",
    { questions: [question], ...scopeArgs(scope), how_many: howMany },
    ctx,
  ));
}

/** Search by topic: pieces that carry the chosen tags, nearest in meaning first. */
export async function searchTags(
  db: RpcCapableClient,
  tags: { understanding: string[]; practice: string[] },
  vector: number[] | null,
  scope: SearchScope,
  howMany: number,
  ctx: RpcContext,
): Promise<string[]> {
  return idsByPoints(await rpcOrThrow<FoundRow[]>(
    db,
    "search_tags",
    {
      understanding: tags.understanding,
      practice: tags.practice,
      vector: vector ? vectorText(vector) : null,
      ...scopeArgs(scope),
      how_many: howMany,
    },
    ctx,
  ));
}

/** Reads pieces in full, by id. Ids the library does not hold are simply absent. */
export async function readPieces(
  db: RpcCapableClient,
  ids: string[],
  withPurports: boolean,
  ctx: RpcContext,
): Promise<Map<string, Piece>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await rpcOrThrow<Piece[]>(
    db,
    "read_pieces",
    { ids: wanted.slice(0, READ_PIECES_MAX), with_purports: withPurports },
    ctx,
  );
  return new Map(rows.map((row) => [row.id, row]));
}

/** The translation piece of a verse the visitor named ("BG 2.13"), or null. */
export async function findVerse(
  db: RpcCapableClient,
  place: string,
  verse: string,
  ctx: RpcContext,
): Promise<{ id: string; verse_id: string } | null> {
  const rows = await rpcOrThrow<{ id: string | null; verse_id: string }[]>(
    db,
    "find_verse",
    { place, verse },
    ctx,
  );
  const row = rows.find((r) => r.id);
  return row ? { id: row.id as string, verse_id: row.verse_id } : null;
}

/** The ācāryas' commentaries on a named verse, edition by edition. */
export async function findCommentaries(
  db: RpcCapableClient,
  places: string[],
  verse: string,
  ctx: RpcContext,
): Promise<string[]> {
  const rows = await rpcOrThrow<{ id: string }[]>(db, "find_commentaries", { places, verse }, ctx);
  return rows.map((row) => row.id);
}

/** What stands on a shelf, by book, kind of text and writer. */
export async function readShelf(
  db: RpcCapableClient,
  shelf: Shelf,
  ctx: RpcContext,
): Promise<ShelfRow[]> {
  return rpcOrThrow<ShelfRow[]>(db, "read_shelf", { which: shelf }, ctx);
}

export async function readTags(db: RpcCapableClient, ctx: RpcContext): Promise<Tag[]> {
  return rpcOrThrow<Tag[]>(db, "read_tags", {}, ctx);
}

export async function libraryHealth(
  db: RpcCapableClient,
  ctx: RpcContext,
): Promise<LibraryHealth | null> {
  const rows = await rpcOrThrow<LibraryHealth[]>(db, "health", {}, ctx);
  return rows[0] ?? null;
}

/** PostgreSQL's text form of a vector: `[0.1,-0.2,…]`. */
export function vectorText(vector: number[]): string {
  return `[${vector.join(",")}]`;
}
