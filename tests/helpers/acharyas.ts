/** A made-up shelf of the previous ācāryas. No line of a real book stands here. */
import type { Piece, ShelfRow } from "@/app/lib/search-v2/library";
import { paragraph, piece } from "./library";

export function shelfRow(over: Partial<ShelfRow> = {}): ShelfRow {
  return { book_id: "brs", title: "Bhakti-rasāmṛta-sindhu", author: "Rūpa Gosvāmī", translator: "HH Bhanu Swami",
    kind: "translation", writer: "HH Bhanu Swami", pieces: 10, ...over };
}

const VISVANATHA = "Viśvanātha Cakravartī Ṭhākura";

export const SHELF: ShelfRow[] = [
  shelfRow(),
  shelfRow({ kind: "commentary", writer: "Jīva Gosvāmī" }),
  shelfRow({ kind: "commentary", writer: VISVANATHA }),
  shelfRow({ kind: "introduction", writer: "not signed" }),
  shelfRow({ book_id: "sb-visvanatha/10", title: "Sārārtha-darśinī, Canto 10", author: "Vyāsadeva", kind: "commentary", writer: VISVANATHA }),
  shelfRow({ book_id: "sb-visvanatha/11", title: "Sārārtha-darśinī, Canto 11", author: "Vyāsadeva", kind: "commentary", writer: VISVANATHA }),
  shelfRow({ book_id: "sb-visvanatha/11", title: "Sārārtha-darśinī, Canto 11", author: "Vyāsadeva" }),
  shelfRow({ book_id: "manah-siksa", title: "Manaḥ-śikṣā", author: "Raghunātha dāsa Gosvāmī" }),
  shelfRow({ book_id: "bg-baladeva", title: "Bhagavad-gītā", author: "Vyāsadeva", kind: "commentary", writer: "Baladeva Vidyābhūṣaṇa" }),
];

/** One piece of Viśvanātha's commentary on a verse of the Bhāgavatam. */
export function commentary(address: string, n = 1, over: Partial<Piece> = {}): Piece {
  const [canto, chapter, number] = address.split("/");
  const body = over.body ?? `[Made-up part ${n} of the commentary on ${address}, long enough to be a passage.]`;
  return piece({
    id: `sb-visvanatha/${address}/commentary/piece-${n}`,
    kind: "commentary",
    writer: VISVANATHA,
    collection: "acharyas",
    has_prabhupada: false,
    body,
    piece: n,
    text_id: `sb-visvanatha/${address}/commentary`,
    verse_id: `sb-visvanatha/${address}`,
    chapter_id: `sb-visvanatha/${canto}/${chapter}`,
    book_id: `sb-visvanatha/${canto}`,
    book_title: `Sārārtha-darśinī, Canto ${canto}`,
    book_author: "Vyāsadeva",
    book_translator: "HH Bhanu Swami",
    book_link: "https://books.example/sarartha",
    cite: `SB ${canto}.${chapter}.${number}`,
    verse_number: number,
    part_number: chapter,
    part_title: "A Chapter",
    paragraphs: [paragraph({ body })],
    ...over,
  });
}

/** One verse of an ācārya's own book. */
export function ownVerse(over: Partial<Piece> = {}): Piece {
  const body = over.body ?? "[Made-up translation of a verse of Rūpa Gosvāmī, long enough to be a passage.]";
  return piece({
    id: "brs/2/5/1/translation/piece-1",
    kind: "translation",
    writer: "HH Bhanu Swami",
    collection: "acharyas",
    has_prabhupada: false,
    body,
    translation: body,
    translator: "HH Bhanu Swami",
    verse_id: "brs/2/5/1",
    chapter_id: "brs/2/5",
    book_id: "brs",
    book_title: "Bhakti-rasāmṛta-sindhu",
    book_author: "Rūpa Gosvāmī",
    book_translator: "HH Bhanu Swami",
    book_link: "https://books.example/brs",
    cite: "Bhakti-rasāmṛta-sindhu 2.5.1",
    verse_number: "1",
    paragraphs: null,
    ...over,
  });
}
