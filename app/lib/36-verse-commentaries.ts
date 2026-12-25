/**
 * 36-verse-commentaries.ts — What the previous ācāryas wrote on one verse
 *
 * For the last part of the verse page. It asks the ācāryas' own shelf for the
 * commentaries on the verse, edition by edition, and joins the parts of one
 * commentary in reading order. Whose words a text holds, and what its book is
 * called, is decided in app/lib/search-v2/acharyas.ts and nowhere else. The
 * words are passed on as stored; nothing here is ever Śrīla Prabhupāda's.
 */
import { commentaryPlaces, describe } from "@/app/lib/search-v2/acharyas";
import { findCommentaries, readPieces, type Piece } from "@/app/lib/search-v2/library";
import { linkOf } from "@/app/lib/search-v2/passage";
import type { RpcCapableClient, RpcContext } from "@/app/lib/search-v2/rpc";

export interface VerseCommentary {
  id: string;
  /** "Śrīla Viśvanātha Cakravartī Ṭhākura", or "Writer not named". */
  acharya: string;
  /** "" + *Sārārtha-varṣiṇī*, or "Commentary on " + *Śrīmad-Bhāgavatam*. */
  book: { before: string; title: string };
  translator: string | null;
  /** What a reader must know before taking the words for the ācārya's own. */
  note: string;
  paragraphs: string[];
  /** True when the book has more on this verse than is printed here. */
  goesOn: boolean;
  url: string | null;
  /** "words": the link opens these very words; "book": the page of the book. */
  opens: "words" | "book" | null;
}

/** `find_commentaries` gives this many pieces at most (database/website-functions.sql). */
const FOUND_MAX = 60;

/** "bg/2/13" → the chapter "bg/2" and the verse "13"; "bg/1/16-18" → "16". */
export function placeAndVerse(id: string): { place: string; verse: string } | null {
  const cut = id.lastIndexOf("/");
  const verse = id.slice(cut + 1).match(/^\d+[a-z]?/i)?.[0];
  return cut > 0 && verse ? { place: id.slice(0, cut), verse } : null;
}

export function joinCommentaries(pieces: Piece[], cutShort: ReadonlySet<string> = new Set()): VerseCommentary[] {
  const texts = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const key = piece.text_id ?? piece.id;
    texts.set(key, [...(texts.get(key) ?? []), piece]);
  }
  return [...texts].map(([id, parts]) => {
    parts.sort((a, b) => a.piece - b.piece);
    const [first] = parts;
    const { acharya, place, translator, note } = describe(first);
    const url = linkOf(first);
    return {
      id,
      acharya,
      book: { before: place.before, title: place.title },
      translator,
      note,
      paragraphs: parts.flatMap((part) => part.body.split(/\n\s*\n/)).map((paragraph) => paragraph.trim()).filter(Boolean),
      goesOn: parts.some((part) => cutShort.has(part.id)),
      url,
      opens: url ? (url === first.book_link ? "book" : "words") : null,
    };
  });
}

/** Empty when no ācārya's edition on the shelf explains this verse. A library that does not answer throws. */
export async function commentariesOn(
  db: RpcCapableClient,
  verseId: string,
  ctx: RpcContext,
): Promise<VerseCommentary[]> {
  const address = placeAndVerse(verseId);
  const places = address ? commentaryPlaces(address.place) : [];
  if (!address || places.length === 0) return [];

  let ids = await findCommentaries(db, places, address.verse, ctx);
  const cutShort = new Set<string>();
  if (ids.length >= FOUND_MAX) {
    // Long commentaries used up the list, so each edition is asked by itself.
    const lists = await Promise.all(places.map((place) => findCommentaries(db, [place], address.verse, ctx)));
    for (const list of lists) if (list.length >= FOUND_MAX) cutShort.add(list[list.length - 1]);
    ids = lists.flat();
  }
  const pieces = await readPieces(db, ids, false, ctx);
  return joinCommentaries(ids.flatMap((id) => pieces.get(id) ?? []), cutShort);
}
