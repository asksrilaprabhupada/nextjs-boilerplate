/**
 * 50-one-shelf.ts — Both sides of Dig Deeper on one shelf
 *
 * The owner, 26 December 2026: "I want it to be universal for both Srila Prabhupada
 * and Previous Acharyas. Otherwise, it is two different dig deeper." One window
 * holds every passage of a search, the best twenty included: everything together,
 * or one side alone. This is the only place where the two sides stand in one list,
 * and there every passage carries the name of who speaks.
 *
 * Here: whose words a passage holds and what stands beside the name, the filters
 * of each view (31-dig-deeper.ts and 49-acharya-shelf.ts have those of one side),
 * and the order. The two sides were judged against the same question by the same
 * reranker, so their scores can be compared; without scores the two lists stand
 * one after the other, Śrīla Prabhupāda's first.
 *
 * Pure: no browser, no React.
 */
import { HIS_FACETS, inBookOrder, kindOf, lectureOn, type DigOrder } from "@/app/lib/31-dig-deeper";
import type { Facet, Path, ShelfChoice } from "@/app/lib/48-shelf-filters";
import { acharyaSide, placeIn } from "@/app/lib/49-acharya-shelf";
import type { SearchPassage, SearchResults } from "@/app/lib/types/01-search";
import type { AdvancedPassage, AdvancedResults } from "@/app/lib/types/02-advanced";

/** What the window shows: both sides, or one of them. */
export type DigSide = "all" | "prabhupada" | "acharyas";

/** Where the window opens, and what is ticked there. */
export interface DigStart { side: DigSide; choice?: ShelfChoice }

/** So many passages stand on each page itself. All of them, and all others, are in Dig Deeper. */
export const ON_THE_PAGE = 20;

export type Shelved =
  | { side: "prabhupada"; key: string; p: SearchPassage }
  | { side: "acharyas"; key: string; p: AdvancedPassage };

/** An answer kept before 26 December 2026 holds only the first lines of what did not stand on the page. */
const withWords = (p: SearchPassage & { snippet?: string }): SearchPassage => (p.text === undefined ? { ...p, text: p.snippet ?? "" } : p);

export const hisShelf = (results: SearchResults | null): Shelved[] =>
  results ? [...(results.passages ?? []), ...(results.additional ?? []).map(withWords)].map((p, i) => ({ side: "prabhupada", key: `p${i}`, p })) : [];

export const theirShelf = (answer: AdvancedResults | null): Shelved[] =>
  (answer?.passages ?? []).map((p) => ({ side: "acharyas", key: p.id, p }));

/* ── who speaks ───────────────────────────────────────────────────────────── */

const PRABHUPADA = "Śrīla Prabhupāda";

/**
 * The name over one of his passages, and what stands beside it. The library's own
 * line ends with the names ("Lecture · Vṛndāvana, 1975 · Śrīla Prabhupāda ·
 * Devotees"); here his name comes first and the others follow as "with Devotees".
 * What the library does not know is said, never guessed.
 */
export function voiceOf(p: SearchPassage): { name: string; where: string } {
  // A speaker is kept as the page prints him, sometimes with his colon; the label has none.
  const names = (p.speaker ?? "").split(" · ").map((n) => n.replace(/[\s:：]+$/u, "")).filter(Boolean);
  const all = names.join(" · ");
  const where = all && p.label.endsWith(` · ${all}`) ? p.label.slice(0, -all.length - 3) : p.label;
  if (p.type !== "lecture") return { name: all || "Writer not named", where };
  const name = names.includes(PRABHUPADA) ? PRABHUPADA : names[0] ?? "Speaker not identified";
  const others = names.filter((n) => n !== name);
  return { name, where: others.length > 0 ? `${where} · with ${others.join(", ")}` : where };
}

/* ── the filters of “Everything” ──────────────────────────────────────────── */

const BG = "Bhagavad-gītā", SB = "Śrīmad-Bhāgavatam", CC = "Śrī Caitanya-caritāmṛta";
const UPANISHADS = "Upaniṣads", HIS_BOOKS = "His other books", THEIR_BOOKS = "The ācāryas' other books";
const SCRIPTURES = [BG, SB, CC, UPANISHADS, "Vedānta-sūtra", "Brahma-saṁhitā", HIS_BOOKS, THEIR_BOOKS];
const LILAS = ["Ādi-līlā", "Madhya-līlā", "Antya-līlā"];

const present = (...steps: (string | null | undefined)[]): Path => steps.filter((s): s is string => Boolean(s));

/** "Śrīmad-Bhāgavatam 6.1.62" → Canto 6, Chapter 1; a title without a number gives the scripture alone. */
function lecturePlace(title: string, scripture: string): Path {
  const [first, second] = title.match(/\d+(?:\.\d+)*/)?.[0].split(".") ?? [];
  if (scripture === BG) return present(BG, first && `Chapter ${first}`);
  if (scripture === SB) return present(SB, first && `Canto ${first}`, first && second && `Chapter ${second}`);
  const lila = LILAS.find((l) => title.includes(l.slice(0, 4)));
  return present(CC, lila, lila && first && `Chapter ${first}`);
}

/** The scripture one of his passages explains or belongs to. Conversations and letters have none. */
function hisScripture(p: SearchPassage): Path[] {
  if (p.type === "letter") return [];
  const subject = p.type === "lecture" ? lectureOn(p) : null;
  if (p.type === "lecture") {
    if (!subject) return [];
    if (subject === BG || subject === SB || subject === CC) return [lecturePlace(p.reference ?? "", subject)];
    if (subject.includes("Īśopaniṣad")) return [[UPANISHADS, "Īśopaniṣad"]];
    return [subject.includes("Brahma-saṁhitā") ? ["Brahma-saṁhitā"] : [HIS_BOOKS, subject]];
  }
  // "Chapter 1: Yoga As Action" and "Chapter 1" are one place.
  const chapter = p.chapter?.match(/^Chapter \d+/)?.[0] ?? p.chapter;
  switch (p.bookId) {
    case "bg": return [present(BG, chapter)];
    case "sb": return [present(SB, p.division, chapter)];
    case "cc": return [present(CC, p.division, chapter)];
    case "iso": return [[UPANISHADS, "Īśopaniṣad"]];
    case "bs": return [["Brahma-saṁhitā"]];
    default: return p.book ? [[HIS_BOOKS, p.book]] : [];
  }
}

/** By the list above, then by the number in each step, then by name. */
function comparePlaces(a: Path = [], b: Path = []): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const [x, y] = [a[i], b[i]];
    if (x === y) continue;
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
    if (i === 0) return SCRIPTURES.indexOf(x) - SCRIPTURES.indexOf(y);
    const rank = (step: string) => (LILAS.includes(step) ? LILAS.indexOf(step) : Number(step.match(/\d+/)?.[0] ?? 0));
    return rank(x) - rank(y) || x.localeCompare(y, "en");
  }
  return 0;
}

function everythingFacets(list: readonly Shelved[], answer: AdvancedResults | null): Facet<Shelved>[] {
  const named = (group: "by" | "book" | "scripture" | "kind", id: string): string =>
    answer?.filters[group].find((option) => option.id === id)?.name ?? id;
  const writers = (s: Shelved): string[] =>
    s.side === "prabhupada" ? [voiceOf(s.p).name] : s.p.fit?.by.map((id) => named("by", id)) ?? [s.p.acharya];
  const many = new Map<string, number>();
  for (const s of list) for (const name of writers(s)) many.set(name, (many.get(name) ?? 0) + 1);
  // His name stands first; then who has the most passages.
  const rank = (s: Shelved): number => {
    const [first] = writers(s);
    return first === PRABHUPADA ? -Infinity : -(many.get(first) ?? 0);
  };
  const scripture = (s: Shelved): readonly Path[] => {
    if (s.side === "prabhupada") return hisScripture(s.p);
    if (!s.p.fit) return [];
    const { scripture: id, book } = s.p.fit;
    return id === "none"
      ? [[THEIR_BOOKS, named("book", book).replace(/ · \d+ volumes$/, "")]]
      : [placeIn(s.p, id, named("scripture", id))];
  };
  return [
    {
      id: "writer", name: "Writer", find: "Find a name", of: (s) => writers(s).map((name) => [name]),
      order: (a, b) => {
        const [x, y] = [rank(a), rank(b)];
        return x === y ? writers(a)[0].localeCompare(writers(b)[0], "en") : x - y;
      },
    },
    {
      id: "scripture", name: "Scripture", of: scripture, order: (a, b) => comparePlaces(scripture(a)[0], scripture(b)[0]),
      chip: (path) => path.slice(path[0] === HIS_BOOKS || path[0] === THEIR_BOOKS ? -1 : 0).join(" · "),
    },
    {
      id: "kind", name: "Kind",
      of: (s) => (s.side === "prabhupada" ? [kindOf(s.p).slice(-1)] : s.p.fit ? [[named("kind", s.p.fit.kind)]] : []),
    },
  ];
}

/* ── one side alone, with its own filters ─────────────────────────────────── */

export function facetsOf(side: DigSide, list: readonly Shelved[], answer: AdvancedResults | null): Facet<Shelved>[] {
  if (side === "all") return everythingFacets(list, answer);
  if (side === "prabhupada") {
    return HIS_FACETS.map(({ order, ...facet }) => ({
      ...facet,
      of: (s) => (s.side === "prabhupada" ? facet.of(s.p) : []),
      ...(order ? { order: (a, b) => (a.side === "prabhupada" && b.side === "prabhupada" ? order(a.p, b.p) : 0) } : {}),
    }));
  }
  if (!answer) return [];
  return acharyaSide(answer.filters).facets.map(({ order, ...facet }) => ({
    ...facet,
    of: (s) => (s.side === "acharyas" ? facet.of(s.p) : []),
    ...(order ? { order: (a, b) => (a.side === "acharyas" && b.side === "acharyas" ? order(a.p, b.p) : 0) } : {}),
  }));
}

/* ── the order ────────────────────────────────────────────────────────────── */

const isNamed = (s: Shelved): boolean => s.p.named === true;
const scoreOf = (s: Shelved): number => (s.side === "prabhupada" ? s.p.rerankScore : s.p.score) ?? -1;

/** Verses the visitor named first, then the better score; his words first where nothing decides. */
const bestFirst = (a: Shelved, b: Shelved): number =>
  Number(isNamed(b)) - Number(isNamed(a))
  || (isNamed(a) ? 0 : scoreOf(b) - scoreOf(a));

/**
 * The passages in the order they are shown, as one list, or as two (his, then
 * theirs) when the books' order was asked for or one side was not judged. `his` and
 * `theirs` arrive in the order of their own answers.
 */
export function shelvesInOrder(
  his: readonly Shelved[], theirs: readonly Shelved[], order: DigOrder, answer: AdvancedResults | null, judged: boolean,
): Shelved[][] {
  if (order === "book") {
    const theirOrder = answer ? acharyaSide(answer.filters).bookOrder : () => 0;
    return [
      [...his].sort((a, b) => (a.side === "prabhupada" && b.side === "prabhupada" ? inBookOrder(a.p, b.p) : 0)),
      [...theirs].sort((a, b) => (a.side === "acharyas" && b.side === "acharyas" ? theirOrder(a.p, b.p) : 0)),
    ].filter((list) => list.length > 0);
  }
  if (his.length > 0 && theirs.length > 0 && judged) return [[...his, ...theirs].sort(bestFirst)];
  return [[...his], [...theirs]].filter((list) => list.length > 0);
}

