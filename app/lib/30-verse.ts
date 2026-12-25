/**
 * 30-verse.ts — One verse for the reader page and its cross-reference previews
 *
 * Asks the library for a verse by its id ("bg/2/13") or by a written reference
 * ("Bg. 2.13") and shapes it for the page. The words are passed on as stored.
 * Only Śrīla Prabhupāda's own shelf opens here; the previous ācāryas' books
 * are shown by Advanced (app/lib/search-v2/advanced.ts) and nowhere else.
 */
import { findVerse } from "@/app/lib/search-v2/library";
import { provenanceNote, readableCite, writerName } from "@/app/lib/search-v2/passage";
import { verseAddressesIn } from "@/app/lib/search-v2/reference";
import { rpcOrThrow, type RpcCapableClient, type RpcContext } from "@/app/lib/search-v2/rpc";

/** What the reader page shows. */
export interface VerseData {
  id: string;
  bookTitle: string;
  /** "Bhagavad-gītā 2.13" */
  reference: string;
  /** "Ādi-līlā · Chapter 1: The Spiritual Masters", or "". */
  chapterLine: string;
  /** Whose words these are not. Usually empty. */
  note: string;
  sanskrit: string | null;
  transliteration: string | null;
  synonyms: string | null;
  translation: string | null;
  purports: { label: string; paragraphs: string[] }[];
  url: string | null;
  previousId: string | null;
  nextId: string | null;
}

interface VerseText {
  text_id: string;
  kind: string;
  writer: string | null;
  body: string;
}

/** A row of `read_verse`; see database/website-functions.sql. */
export interface VerseRow {
  id: string;
  book_id: string;
  book_title: string;
  collection: string;
  cite: string | null;
  sanskrit: string | null;
  transliteration: string | null;
  synonyms: string | null;
  translation: string | null;
  translator: string | null;
  link: string | null;
  chapter_number: string | null;
  chapter_title: string | null;
  chapter_label: string | null;
  canto_number: string | null;
  canto_title: string | null;
  canto_label: string | null;
  texts: VerseText[] | null;
  previous_id: string | null;
  next_id: string | null;
}

/** Ids are the library's own short names: "bg/2/13", "cc/adi/1/1". */
export const isVerseId = (id: string): boolean => /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9._-]+){1,6}$/i.test(id);

function chapterLineOf(row: VerseRow): string {
  const canto = /^\d+$/.test(row.canto_number ?? "")
    ? `Canto ${row.canto_number}`
    : row.canto_title || row.canto_label || "";
  const chapter = /^\d+$/.test(row.chapter_number ?? "")
    ? `Chapter ${row.chapter_number}${row.chapter_title ? `: ${row.chapter_title}` : ""}`
    : row.chapter_title || row.chapter_label || "";
  return [canto, chapter].filter(Boolean).join(" · ");
}

export function verseFromRow(row: VerseRow): VerseData {
  const purports = new Map<string, { label: string; paragraphs: string[] }>();
  for (const text of row.texts ?? []) {
    const known = purports.get(text.text_id);
    if (known) {
      known.paragraphs.push(text.body);
      continue;
    }
    const kind = text.kind ? text.kind[0].toUpperCase() + text.kind.slice(1) : "Purport";
    purports.set(text.text_id, {
      label: [kind, writerName(text.writer)].filter(Boolean).join(" · "),
      paragraphs: [text.body],
    });
  }
  return {
    id: row.id,
    bookTitle: row.book_title,
    reference: readableCite(row),
    chapterLine: chapterLineOf(row),
    note: provenanceNote({
      collection: row.collection,
      writer: row.translator ?? row.texts?.[0]?.writer ?? null,
      has_prabhupada: false,
    }),
    sanskrit: row.sanskrit,
    transliteration: row.transliteration,
    synonyms: row.synonyms,
    translation: row.translation,
    purports: [...purports.values()],
    url: row.link && /^https:\/\//.test(row.link) ? row.link : null,
    previousId: row.previous_id,
    nextId: row.next_id,
  };
}

export async function verseById(
  db: RpcCapableClient,
  id: string,
  ctx: RpcContext,
): Promise<VerseData | null> {
  if (!isVerseId(id)) return null;
  const rows = await rpcOrThrow<VerseRow[]>(db, "read_verse", { asked: id }, ctx);
  const row = rows[0];
  return row && row.collection === "prabhupada" ? verseFromRow(row) : null;
}

export async function verseByReference(
  db: RpcCapableClient,
  reference: string,
  ctx: RpcContext,
): Promise<VerseData | null> {
  const [address] = verseAddressesIn(reference);
  if (!address) return null;
  const found = await findVerse(db, address.place, address.verse, ctx);
  return found ? verseById(db, found.verse_id, ctx) : null;
}
