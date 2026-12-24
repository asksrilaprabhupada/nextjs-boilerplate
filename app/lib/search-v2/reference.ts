/**
 * reference.ts — Recognising a scripture reference inside a question.
 *
 * "BG 2.13", "Bhagavad-gita 2.13", "SB 1.2.6", "Cc. Madhya 8.128", "Isopanisad
 * mantra 1": a devotee who writes one of these is naming a verse, and that verse
 * must be on the page whatever the ranking says. This module turns the written
 * form into the library's own address (`bg/2` + `13`) for the exact lookup.
 *
 * It decides nothing else. "What does BG 18.66 mean about surrender?" is a real
 * question that happens to cite a verse: it is searched like every question, and
 * the cited verse is shown as well. Only an input that is NOTHING BUT a citation
 * skips the language model, because there is no wording to understand.
 *
 * Mechanical and pure: no question mark is looked for, nothing a model decides.
 */

export interface VerseAddress {
  /** The library's id of the chapter (or of a book without chapters). */
  place: string;
  /** One verse number. For a range, its first verse. */
  verse: string;
  /** How the address reads to a person, for logs and tests: "BG 2.13". */
  label: string;
}

type Shape = "chapter.verse" | "canto.chapter.verse" | "division.chapter.verse" | "verse";

interface ScriptureName {
  siglum: string;
  /** The library's book id. */
  book: string;
  shape: Shape;
  /** Written forms, matched after accents are folded away. */
  pattern: string;
}

/** Longer names first, so "bhagavad gita as it is" is not read as "gita". */
const SCRIPTURES: readonly ScriptureName[] = [
  { siglum: "BG", book: "bg", shape: "chapter.verse", pattern: String.raw`bhagavad\s*-?\s*g[ie]+ta(?:\s+as\s+it\s+is)?|b\.?\s?g\.?|g[ie]+ta` },
  { siglum: "SB", book: "sb", shape: "canto.chapter.verse", pattern: String.raw`s(?:h?ri)mad\s*-?\s*bh?ag[ao]?[vw]a?tam|bh?ag[ao]?[vw]a?tam|bhagavata\s+purana|s\.?\s?b\.?` },
  { siglum: "CC", book: "cc", shape: "division.chapter.verse", pattern: String.raw`(?:s(?:h)?ri\s+)?ch?aitanya\s*-?\s*ch?aritamr[iu]?ta|c\.?\s?c\.?` },
  { siglum: "NOI", book: "noi", shape: "verse", pattern: String.raw`nectar\s+of\s+instruction|upades[h]?amr[iu]?ta|noi` },
  { siglum: "ISO", book: "iso", shape: "verse", pattern: String.raw`(?:s(?:h)?ri\s+)?is[h]?opanis[h]?ad|iso` },
  { siglum: "NBS", book: "nbs", shape: "verse", pattern: String.raw`narada\s*-?\s*bhakti\s*-?\s*sutras?|nbs` },
  { siglum: "BS", book: "bs", shape: "chapter.verse", pattern: String.raw`(?:s(?:h)?ri\s+)?brahma\s*-?\s*samhita|bs` },
  { siglum: "MM", book: "mm", shape: "verse", pattern: String.raw`mukunda\s*-?\s*mala(?:\s*-?\s*stotra)?|mms?(?=\s*(?:mantra|text|verse|\d+\W*$))` },
];

/** Words a devotee may write between the numbers: "chapter 2 verse 13". */
const FILLER = String.raw`(?:\s*[,.:]?\s*(?:canto|chapter|ch|lila|verses?|texts?|mantras?|slokas?|shlokas?|sutras?)\b\.?)?`;
/** Between the name and the first number: anything short, or nothing. */
const GAP = String.raw`${FILLER}\s*[.:,\s-]?\s*`;
/** Between two numbers something must stand, or "700" would read as 70 and 0. */
const BETWEEN = String.raw`(?=\D)${GAP}`;
const LAST = String.raw`(\d{1,3})(?:\s*[-–]\s*\d{1,3})?(?![\d.]*\d)`;

const TAIL: Record<Shape, string> = {
  verse: String.raw`${GAP}${LAST}`,
  "chapter.verse": String.raw`${GAP}(\d{1,2})${BETWEEN}${LAST}`,
  "canto.chapter.verse": String.raw`${GAP}(\d{1,2})${BETWEEN}(\d{1,2})${BETWEEN}${LAST}`,
  "division.chapter.verse": String.raw`[\s.,-]*(adi|madhya|antya)(?:\s*-?\s*lila)?${GAP}(\d{1,2})${BETWEEN}${LAST}`,
};

const COMPILED = SCRIPTURES.map((name) => ({
  ...name,
  anywhere: new RegExp(String.raw`(?:^|[^a-z0-9])(?:${name.pattern})${TAIL[name.shape]}`, "gi"),
  alone: new RegExp(String.raw`^\s*(?:${name.pattern})${TAIL[name.shape]}\s*[.?!]*\s*$`, "i"),
}));

/** Accents folded away, so "Śrīmad-Bhāgavatam" reads as "srimad-bhagavatam". */
function fold(text: string): string {
  return (text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function addressFrom(name: ScriptureName, numbers: string[]): VerseAddress {
  const plain = numbers.map((n) => (/^\d+$/.test(n) ? String(Number(n)) : n.toLowerCase()));
  const verse = plain[plain.length - 1];
  const above = plain.slice(0, -1);
  const written = name.shape === "division.chapter.verse"
    ? `${plain[0][0].toUpperCase()}${plain[0].slice(1)} ${plain.slice(1).join(".")}`
    : plain.join(".");
  return {
    place: [name.book, ...above].join("/"),
    verse,
    label: `${name.siglum} ${written}`,
  };
}

/** More named verses than this in one question are searched, not pinned. */
export const MAX_NAMED_VERSES = 3;

/** The verses a question names, in the order written. Often none. */
export function verseAddressesIn(query: string): VerseAddress[] {
  const folded = fold(query);
  const found: { at: number; address: VerseAddress }[] = [];
  for (const name of COMPILED) {
    for (const m of folded.matchAll(name.anywhere)) {
      found.push({
        at: m.index,
        address: addressFrom(name, m.slice(1).filter((x) => x !== undefined)),
      });
    }
  }
  const seen = new Set<string>();
  return found
    .sort((a, b) => a.at - b.at)
    .map((f) => f.address)
    .filter((address) => !seen.has(address.label) && Boolean(seen.add(address.label)))
    .slice(0, MAX_NAMED_VERSES);
}

/** Is the input NOTHING BUT a citation? Anchored at both ends. */
export function isBareReference(query: string): boolean {
  const folded = fold(query);
  return COMPILED.some((name) => name.alone.test(folded));
}
