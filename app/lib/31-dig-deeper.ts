/**
 * 31-dig-deeper.ts — Śrīla Prabhupāda's side of Dig Deeper: its filters and its order
 *
 * Works on what the server sent with each passage: its kind, its book, canto or
 * līlā and chapter as the library itself holds them, its date, place and receiver.
 * Only "Lectures on" reads something: the title of a lecture, which begins with
 * the book it explains. How filters work together is in 48-shelf-filters.ts.
 *
 * There is no filter for the speaker and none for a topic, as the owner decided.
 */
import type { Facet, Path } from "@/app/lib/48-shelf-filters";
import type { PassageIdentity } from "@/app/lib/types/01-search";

export type DigSource = "scripture" | "lecture" | "letter";
export type DigOrder = "best" | "book";

export function sourceOf(type: PassageIdentity["type"]): DigSource {
  return type === "lecture" || type === "letter" ? type : "scripture";
}

export function countSources(list: readonly Pick<PassageIdentity, "type">[]): Record<DigSource, number> {
  const counts: Record<DigSource, number> = { scripture: 0, lecture: 0, letter: 0 };
  for (const passage of list) counts[sourceOf(passage.type)] += 1;
  return counts;
}

/* ── book order ───────────────────────────────────────────────────────────── */

/** His three great works first, then the other verse books; the rest by name. */
const BOOK_ORDER = ["bg", "sb", "cc", "iso", "noi", "bs", "nbs", "mm"];
const DIVISION_ORDER: Readonly<Record<string, number>> = {
  "Ādi-līlā": 1,
  "Madhya-līlā": 2,
  "Antya-līlā": 3,
};
const SOURCE_ORDER: Readonly<Record<DigSource, number>> = { scripture: 0, lecture: 1, letter: 2 };
const LAST = Number.MAX_SAFE_INTEGER;

const firstNumber = (value: string | null, pattern = /(\d+)/): number => {
  const match = value?.match(pattern);
  return match ? Number(match[1]) : LAST;
};

const bookRank = (p: PassageIdentity): number => {
  const place = BOOK_ORDER.indexOf(p.bookId ?? "");
  return place === -1 ? BOOK_ORDER.length : place;
};
const divisionRank = (division: string | null): number =>
  division ? DIVISION_ORDER[division] ?? firstNumber(division) : 0;
/** Prefaces and introductions have no number and stand before chapter 1. */
const chapterRank = (chapter: string | null): number =>
  chapter && /^Chapter \d/.test(chapter) ? firstNumber(chapter) : 0;
const verseRank = (p: PassageIdentity): number =>
  p.type === "book" ? 0 : firstNumber(p.reference, /(\d+)(?:\s*[-–]\s*\d+)?\s*$/);

/** Dates are stored as "1972-07-04", some only as a year or a month. */
function dateRank(date: string | null): number {
  const [, year, month = "0", day = "0"] = date?.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/) ?? [];
  return year ? Number(year) * 10_000 + Number(month) * 100 + Number(day) : LAST;
}

/** Books by book, canto, chapter and verse; talks and letters oldest first. */
export function inBookOrder(a: PassageIdentity, b: PassageIdentity): number {
  const sources = SOURCE_ORDER[sourceOf(a.type)] - SOURCE_ORDER[sourceOf(b.type)];
  if (sources) return sources;
  if (sourceOf(a.type) !== "scripture") return dateRank(a.date) - dateRank(b.date);
  return bookRank(a) - bookRank(b)
    || (a.book ?? "").localeCompare(b.book ?? "", "en")
    || divisionRank(a.division) - divisionRank(b.division)
    || (a.division ?? "").localeCompare(b.division ?? "", "en")
    || chapterRank(a.chapter) - chapterRank(b.chapter)
    || (a.chapter ?? "").localeCompare(b.chapter ?? "", "en")
    || verseRank(a) - verseRank(b);
}

/* ── the filters ──────────────────────────────────────────────────────────── */

/** The first word of each kind, as the tabs of the answer call them. */
export const SOURCE_NAME: Readonly<Record<DigSource, string>> = { scripture: "Books", lecture: "Talks", letter: "Letters" };

/** Every kind, in the order it is offered. */
const KINDS = [
  "Translations of verses", "Purports", "Chapters of books",
  "Lectures", "Conversations", "Morning walks", "Interviews", "Press conferences",
];

function kindOf(p: PassageIdentity): Path {
  const source = SOURCE_NAME[sourceOf(p.type)];
  switch (p.type) {
    case "verse": return [source, KINDS[0]];
    case "purport": return [source, KINDS[1]];
    case "book": return [source, KINDS[2]];
    // An answer kept from before 26 December 2026 does not say what talk it was.
    case "lecture": return p.talk ? [source, `${p.talk}s`] : [source];
    case "letter": return [source];
  }
}
const kindRank = (p: PassageIdentity): number =>
  SOURCE_ORDER[sourceOf(p.type)] * 100 + KINDS.indexOf(kindOf(p)[1] ?? "");

/** The books he lectured on, as the titles of his lectures begin. */
const LECTURED_ON: readonly (readonly [begins: RegExp, book: string])[] = [
  [/^Bhagavad-gītā/u, "Bhagavad-gītā"],
  [/^(Śrīmad-)?Bhāgavatam/u, "Śrīmad-Bhāgavatam"],
  [/^(Śrī )?Caitanya-caritāmṛta/u, "Śrī Caitanya-caritāmṛta"],
  [/^(The )?Nectar of Devotion/u, "The Nectar of Devotion"],
  [/^(Śrī )?Īśopaniṣad/u, "Śrī Īśopaniṣad"],
  [/^(Śrī )?Brahma-saṁhitā/u, "Śrī Brahma-saṁhitā"],
];
const OTHER_SUBJECTS = "Other subjects";

function lectureOn(p: PassageIdentity): Path[] {
  if (p.type !== "lecture" || p.talk !== "Lecture") return [];
  const title = (p.reference ?? "").trim();
  return [[LECTURED_ON.find(([begins]) => begins.test(title))?.[1] ?? OTHER_SUBJECTS]];
}
const lectureRank = (p: PassageIdentity): number => {
  const at = LECTURED_ON.findIndex(([, book]) => book === lectureOn(p)[0]?.[0]);
  return at === -1 ? LECTURED_ON.length : at;
};

const yearOf = (p: PassageIdentity): string | null => p.date?.match(/^\d{4}/)?.[0] ?? null;
const only = (name: string | null | undefined): Path[] => (name?.trim() ? [[name.trim()]] : []);

export const HIS_FACETS: readonly Facet<PassageIdentity>[] = [
  { id: "kind", name: "Kind", of: (p) => [kindOf(p)], order: (a, b) => kindRank(a) - kindRank(b), chip: (path) => path[path.length - 1] },
  {
    id: "book", name: "Book", find: "Find a book", order: inBookOrder,
    of: (p) => (p.book ? [[p.book, p.division, p.chapter].filter((x): x is string => Boolean(x))] : []),
  },
  { id: "about", name: "Lectures on", of: lectureOn, order: (a, b) => lectureRank(a) - lectureRank(b), chip: ([book]) => `Lectures on: ${book}` },
  { id: "year", name: "Year", look: "pills", of: (p) => only(yearOf(p)), order: (a, b) => dateRank(a.date) - dateRank(b.date) },
  { id: "place", name: "Place", find: "Find a place", of: (p) => only(p.location) },
  { id: "to", name: "Letters to", find: "Find a name", of: (p) => only(p.recipient), chip: ([name]) => `Letters to ${name}` },
];
