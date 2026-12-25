/**
 * 43-review.ts — What the review page asks, and what it gets back
 *
 * The contract between /review (app/components/review), its one address
 * (app/api/review/route.ts) and the visit book (server/visits/visits.sql), and
 * the small helpers that put numbers and times into words. Pure, but for `askReview`.
 */
import type { ActKind, ActShelf } from "@/app/lib/41-tell";
import type { SearchResults } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";

export type ReviewShelf = "prabhupada" | "acharyas";
export type Mark = "good" | "partly" | "wrong";
export const REVIEW_ASKS = ["sign-in", "sign-out", "overview", "questions", "one", "judge", "download"] as const;
export type ReviewAsk = (typeof REVIEW_ASKS)[number];

/** Null: everything that is kept. */
export type Period = 1 | 7 | 30 | null;
export const PERIODS: readonly { days: Period; name: string }[] = [
  { days: 1, name: "Today" }, { days: 7, name: "7 days" }, { days: 30, name: "30 days" }, { days: null, name: "All" },
];

export interface Totals {
  visitors: number;
  pages: number;
  questions: number;
  /** Searches in the ācāryas' books alone, mostly with filters. */
  filtered: number;
  /** Searches that failed, missed a step or found nothing; the three numbers below. */
  trouble: number;
  failed: number;
  missing: number;
  nothing: number;
  median_ms: number | null;
  reviewed: number;
  good: number;
  partly: number;
  wrong: number;
}

export interface Counted { name: string; times: number }
export interface DayCount { day: string; visitors: number; questions: number }

export interface Overview {
  totals: Totals;
  /** The stretch of the same length before this one. */
  before: Totals | null;
  /** When the first visit was kept. */
  first: string | null;
  days: DayCount[];
  /** Questions in each hour of the day, German time. */
  hours: number[];
  asked: { words: string; times: number; id: string }[];
  topics: Counted[];
  countries: Counted[];
  devices: Counted[];
  came_from: Counted[];
  pages: Counted[];
  steps: Record<"seen" | "whole" | "read" | "dig" | "acharyas" | "open" | "copy", number> & { reach: number | null };
  books: Counted[];
  opened: Counted[];
}

export interface Judged { mark: Mark | null; note: string | null; unfit: number[] | null }

export interface KeptAnswer extends Judged {
  state: "ok" | "missing" | "failed";
  code: string | null;
  ms: number | null;
  passages: number;
  /** Lines of Dig Deeper. */
  more: number;
  seen: boolean;
  /** The furthest passage that came onto the screen. */
  reach: number | null;
}

export interface QuestionRow {
  id: string;
  at: string;
  words: string;
  corrected: string | null;
  topics: { name: string; side: "understanding" | "practice" }[];
  filters: Record<string, string[]> | null;
  country: string | null;
  device: string | null;
  own: boolean;
  answers: Partial<Record<ReviewShelf, KeptAnswer>>;
}

export interface QuestionList { rows: QuestionRow[]; more: boolean }

export interface KeptAct { at: string; shelf: ActShelf; act: ActKind; nr: number | null }

export interface OneQuestion extends QuestionRow {
  came_from: string | null;
  /** The very answers the visitor got. */
  exact: { prabhupada?: SearchResults; acharyas?: AdvancedResults };
  acts: KeptAct[];
  same_visitor: { id: string; at: string; words: string }[];
}

/** Which questions the list shows. */
export const ONLY = [
  { only: null, name: "All" },
  { only: "open", name: "Not reviewed" },
  { only: "good", name: "Good" },
  { only: "partly", name: "Partly" },
  { only: "wrong", name: "Wrong" },
  { only: "trouble", name: "Search trouble" },
] as const;
export type Only = (typeof ONLY)[number]["only"];

export const MARKS: readonly { mark: Mark; name: string; sign: string }[] = [
  { mark: "good", name: "Good", sign: "✓" }, { mark: "partly", name: "Partly", sign: "~" }, { mark: "wrong", name: "Wrong", sign: "✕" },
];

/* ── asking ───────────────────────────────────────────────────────────────── */

/** Why the visit book did not answer. "signed_out" shows the password again. */
export type ReviewTrouble = "signed_out" | "password" | "wait" | "not_there" | "unknown";

export class ReviewError extends Error {
  constructor(readonly trouble: ReviewTrouble) {
    super(trouble);
  }
}

const TROUBLES: readonly string[] = ["signed_out", "password", "wait", "not_there"];

async function send(ask: ReviewAsk, question: object): Promise<Response> {
  let response: Response;
  try {
    response = await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...question, ask }),
      cache: "no-store",
    });
  } catch {
    throw new ReviewError("not_there");
  }
  if (response.ok) return response;
  const { code } = (await response.json().catch(() => ({}))) as { code?: string };
  throw new ReviewError(code && TROUBLES.includes(code) ? (code as ReviewTrouble) : "unknown");
}

export async function askReview<T>(ask: Exclude<ReviewAsk, "download">, question: object = {}): Promise<T> {
  return (await send(ask, question)).json() as Promise<T>;
}

export async function downloadQuestions(question: object): Promise<Blob> {
  return (await send("download", question)).blob();
}

export const TROUBLE_WORDS: Record<ReviewTrouble, string> = {
  signed_out: "Please sign in again.",
  password: "That is not the password.",
  wait: "Too many wrong tries. Please wait ten minutes.",
  not_there: "The storage on the server does not answer. Visits and answers may not be kept right now.",
  unknown: "Something went wrong. Please try again.",
};

/* ── words for numbers ────────────────────────────────────────────────────── */

const GERMANY = { timeZone: "Europe/Berlin" } as const;
export const inFull = (n: number): string => n.toLocaleString("en-US");

/** "Fri 25 Dec, 15:58" */
export function when(at: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    ...GERMANY, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}`;
}

/** A calendar day "2026-12-25" as "25 Dec". */
export const dayName = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const seconds = (ms: number | null): string => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`);

/** "Germany" for "DE". */
export function countryName(code: string): string {
  if (!code) return "Not known";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "3 more than the 7 days before", or null when there is nothing to compare with (nothing was kept yet). */
export function compared(now: number, before: number | undefined, days: Period): string | null {
  if (!before || days === null) return null;
  const stretch = days === 1 ? "yesterday" : `the ${days} days before`;
  if (now === before) return `same as ${stretch}`;
  return `${inFull(Math.abs(now - before))} ${now > before ? "more" : "fewer"} than ${stretch}`;
}

export interface Bar extends Omit<DayCount, "day"> {
  /** Under the bar, and in the table. */
  name: string;
}

/** One bar for each day; for a long stretch one for each week or month, so that the bars stay readable. */
export function barsOf(days: readonly DayCount[]): Bar[] {
  if (days.length <= 31) return days.map(({ day, visitors, questions }) => ({ name: dayName(day), visitors, questions }));
  const monthly = days.length > 7 * 26;
  const bars = new Map<string, Bar>();
  days.forEach(({ day, visitors, questions }, i) => {
    // Weeks are counted back from today, so the last bar is always a full one.
    const key = monthly ? day.slice(0, 7) : String(Math.floor((days.length - 1 - i) / 7));
    const bar = bars.get(key);
    if (bar) {
      bar.visitors += visitors;
      bar.questions += questions;
    } else {
      const name = monthly
        ? new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" })
        : `from ${dayName(day)}`;
      bars.set(key, { name, visitors, questions });
    }
  });
  return [...bars.values()];
}

/** A round number at the top of a chart, and the lines below it. */
export function scale(most: number): number[] {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];
  const step = steps.find((s) => most / s <= 4) ?? 200_000;
  const top = Math.max(1, Math.ceil(most / step));
  return Array.from({ length: top + 1 }, (_, i) => i * step);
}

const SHELF_WORDS: Record<ActShelf, string> = {
  prabhupada: "Śrīla Prabhupāda's answer", dig: "Dig Deeper", acharyas: "the ācāryas' passages",
};
const PASSAGE_ACTS: Partial<Record<ActKind, string>> = { read: "Read", open: "Opened the source of", copy: "Copied" };

/** What was done with an answer, in the order it happened; the furthest passage once for each shelf. */
export function didWords(acts: readonly KeptAct[]): { at: string; words: string }[] {
  const lines: { at: string; words: string }[] = [];
  const reached = new Map<ActShelf, KeptAct>();
  for (const act of acts) {
    const where = SHELF_WORDS[act.shelf];
    if (act.act === "reach") {
      if ((reached.get(act.shelf)?.nr ?? 0) < (act.nr ?? 0)) reached.set(act.shelf, act);
    } else if (act.act === "seen") {
      lines.push({ at: act.at, words: act.shelf === "dig" ? "Opened Dig Deeper" : `Saw ${where}` });
    } else if (act.act === "whole") {
      lines.push({ at: act.at, words: `Showed all of ${where}` });
    } else {
      const line = act.shelf === "dig" ? "line" : "passage";
      lines.push({ at: act.at, words: `${PASSAGE_ACTS[act.act]} ${line} ${act.nr ?? "?"}${act.act === "read" ? " in full" : ""}, in ${where}` });
    }
  }
  for (const { at, shelf, nr } of reached.values()) lines.push({ at, words: `Read down to passage ${nr} of ${SHELF_WORDS[shelf]}` });
  return lines.sort((a, b) => a.at.localeCompare(b.at));
}
