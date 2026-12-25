/**
 * 31-dig-deeper.ts — Sorting and filtering behind the Dig Deeper screen
 *
 * Works on what the server sent with each passage: its kind, and its book,
 * canto or līlā, and chapter as the library itself holds them. Nothing is read
 * out of a label or guessed from a neighbour.
 */
import type { AdditionalSearchPassage } from "@/app/lib/types/01-search";

export type DigSource = "scripture" | "lecture" | "letter";
export type DigOrder = "best" | "book";

export interface DigFilters {
  source: DigSource | null;
  book: string | null;
  division: string | null;
  chapter: string | null;
}

export const NO_FILTERS: DigFilters = { source: null, book: null, division: null, chapter: null };

export function sourceOf(type: AdditionalSearchPassage["type"]): DigSource {
  return type === "lecture" || type === "letter" ? type : "scripture";
}

export function countSources(
  list: readonly Pick<AdditionalSearchPassage, "type">[],
): Record<DigSource, number> {
  const counts: Record<DigSource, number> = { scripture: 0, lecture: 0, letter: 0 };
  for (const passage of list) counts[sourceOf(passage.type)] += 1;
  return counts;
}

export function filterShelf(
  list: readonly AdditionalSearchPassage[],
  filters: DigFilters,
): AdditionalSearchPassage[] {
  return list.filter((p) =>
    (!filters.source || sourceOf(p.type) === filters.source)
    && (!filters.book || p.book === filters.book)
    && (!filters.division || p.division === filters.division)
    && (!filters.chapter || p.chapter === filters.chapter));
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

const bookRank = (p: AdditionalSearchPassage): number => {
  const place = BOOK_ORDER.indexOf(p.bookId ?? "");
  return place === -1 ? BOOK_ORDER.length : place;
};
const divisionRank = (division: string | null): number =>
  division ? DIVISION_ORDER[division] ?? firstNumber(division) : 0;
/** Prefaces and introductions have no number and stand before chapter 1. */
const chapterRank = (chapter: string | null): number =>
  chapter && /^Chapter \d/.test(chapter) ? firstNumber(chapter) : 0;
const verseRank = (p: AdditionalSearchPassage): number =>
  p.type === "book" ? 0 : firstNumber(p.reference, /(\d+)(?:\s*[-–]\s*\d+)?\s*$/);

function byBook(a: AdditionalSearchPassage, b: AdditionalSearchPassage): number {
  return bookRank(a) - bookRank(b) || (a.book ?? "").localeCompare(b.book ?? "", "en");
}

function byPlace(a: AdditionalSearchPassage, b: AdditionalSearchPassage): number {
  return divisionRank(a.division) - divisionRank(b.division)
    || (a.division ?? "").localeCompare(b.division ?? "", "en")
    || chapterRank(a.chapter) - chapterRank(b.chapter)
    || (a.chapter ?? "").localeCompare(b.chapter ?? "", "en");
}

/** Books by book, canto, chapter and verse; talks and letters oldest first. */
function inBookOrder(a: AdditionalSearchPassage, b: AdditionalSearchPassage): number {
  const sources = SOURCE_ORDER[sourceOf(a.type)] - SOURCE_ORDER[sourceOf(b.type)];
  if (sources) return sources;
  if (sourceOf(a.type) === "scripture") {
    return byBook(a, b) || byPlace(a, b) || verseRank(a) - verseRank(b);
  }
  return dateRank(a.date) - dateRank(b.date);
}

/** Dates are stored as "1972-07-04", some only as a year or a month. */
function dateRank(date: string | null): number {
  const [, year, month = "0", day = "0"] = date?.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/) ?? [];
  return year ? Number(year) * 10_000 + Number(month) * 100 + Number(day) : LAST;
}

/** "Best match" is the order the answer came in; it is never rebuilt here. */
export function sortShelf(
  list: readonly AdditionalSearchPassage[],
  order: DigOrder,
): AdditionalSearchPassage[] {
  return order === "book" ? [...list].sort(inBookOrder) : [...list];
}

/* ── what the shelf offers ────────────────────────────────────────────────── */

export function booksOnShelf(list: readonly AdditionalSearchPassage[]): string[] {
  const books = list.filter((p) => sourceOf(p.type) === "scripture" && p.book).sort(byBook);
  return [...new Set(books.map((p) => p.book as string))];
}

export interface ShelfChapter {
  division: string | null;
  chapter: string | null;
}

export function chaptersOnShelf(
  list: readonly AdditionalSearchPassage[],
  book: string | null,
): ShelfChapter[] {
  if (!book) return [];
  const seen = new Map<string, ShelfChapter>();
  for (const p of list.filter((x) => x.book === book && (x.division || x.chapter)).sort(byPlace)) {
    seen.set(`${p.division ?? ""}|${p.chapter ?? ""}`, { division: p.division, chapter: p.chapter });
  }
  return [...seen.values()];
}
