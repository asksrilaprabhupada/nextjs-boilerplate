/**
 * 40-visits.ts — What the website keeps: a count of visits, the questions, the exact answers
 *
 * Server code only. It hands each record to the visit book (server/visits), a
 * small program on our own server, beside the library but apart from it. The
 * owner reads it on /review (app/api/review/route.ts).
 *
 * THE SEARCH NEVER WAITS FOR IT AND NEVER NEEDS IT. A record leaves after the
 * visitor has the answer. If the visit book is slow, full or not there, the
 * record is lost, one short line stands in the log, and nobody notices.
 *
 * NOTHING ABOUT WHO (the owner, 25 December 2026: "I just need visitor count. Not
 * who and not even name or IP address. Just question and answers."). A record has
 * no address, no country, no device and no mark of a visitor, and nothing ties
 * two questions together. A visit is one more in the number of the day.
 *
 * Not kept at all: whoever switched it off on /privacy, whoever's browser says
 * "do not track me", and robots.
 */
import { after } from "next/server";
import { librarySettings } from "@/app/lib/01-library-door";
import { PRIVATE_COOKIE, REVIEW_COOKIE } from "@/app/lib/41-tell";

export interface KeptTopic {
  name: string;
  side: "understanding" | "practice";
}

export type VisitRecord =
  /** The website was opened. */
  | { what: "visit" }
  | {
      what: "answer";
      /** The request id that stands under the answer. */
      id: string;
      shelf: "prabhupada" | "acharyas";
      words: string;
      corrected: string | null;
      topics: KeptTopic[];
      /** Null for a question asked in the box; the names of the filters for a filtered Advanced search. */
      filters: Record<string, string[]> | null;
      /** "missing": a step of the search was missing. */
      state: "ok" | "missing" | "failed";
      code: string | null;
      ms: number;
      /** The answer exactly as the page received it. */
      answer: object | null;
    };

const ROBOTS = /bot\b|bots\b|crawl|spider|slurp|preview|headless|lighthouse|monitor|facebookexternalhit|whatsapp|curl|wget|python|^node|undici|axios|okhttp|java\/|go-http/i;

/** Looks at the request only to decide whether anything may be kept of it. Nothing it reads is passed on. */
export function mayKeep(headers: Headers): boolean {
  const browser = headers.get("user-agent") ?? "";
  const site = headers.get("sec-fetch-site");
  if (!browser || ROBOTS.test(browser) || (site && site !== "same-origin")) return false;
  const cookies = (headers.get("cookie") ?? "").split(/;\s*/).map((pair) => pair.split("=")[0]);
  if (cookies.includes(PRIVATE_COOKIE)) return false;
  // The owner's own questions are kept in any case: signing in to /review asks for it.
  return cookies.includes(REVIEW_COOKIE) || (headers.get("sec-gpc") !== "1" && headers.get("dnt") !== "1");
}

const SAVE_TIMEOUT_MS = 6_000;
/** Until the visit book is on the server, or while its address is closed, it is asked only now and then. */
const NOT_THERE_FOR_MS = 5 * 60 * 1000;
let notThereUntil = 0;

/** PostgreSQL cannot store a zero character or half a letter; everything else stays as it is. */
const storable = (_key: string, value: unknown): unknown =>
  typeof value === "string" ? value.replace(/[\u0000\p{Cs}]/gu, "\uFFFD") : value;

/** Hands one record over. Never throws, and logs a short code only, never a question. */
export async function save(record: VisitRecord): Promise<void> {
  const door = librarySettings();
  if (!door || Date.now() < notThereUntil) return;
  let code = "";
  // An answer is stored once however often it is sent; a visit sent twice would count twice.
  const attempts = record.what === "answer" ? 2 : 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const reply = await fetch(`${door.url}/visits/save`, {
        method: "POST",
        headers: { Authorization: `Bearer ${door.key}`, "Content-Type": "application/json" },
        body: JSON.stringify(record, storable),
        cache: "no-store",
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      });
      await reply.arrayBuffer();
      if (reply.ok) return;
      code = `HTTP${reply.status}`;
      if (reply.status === 404) notThereUntil = Date.now() + NOT_THERE_FOR_MS;
      if (reply.status < 500) break;
    } catch (error) {
      code = error instanceof Error ? error.name : "unknown";
    }
  }
  console.warn(JSON.stringify({ level: "warn", event: "visits.not_kept", what: record.what, code }));
}

/** Runs after the visitor has everything. Outside a running server (a test) it simply runs. */
export function afterResponse(work: () => Promise<void>): void {
  const quietly = () => work().catch((error: unknown) => {
    console.warn(JSON.stringify({ level: "warn", event: "visits.not_kept", code: error instanceof Error ? error.name : "unknown" }));
  });
  try {
    after(quietly);
  } catch {
    void quietly();
  }
}

/** For tests. */
export function forgetNotThere(): void {
  notThereUntil = 0;
}
