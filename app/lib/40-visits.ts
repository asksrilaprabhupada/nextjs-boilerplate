/**
 * 40-visits.ts — What the website keeps: visits, questions, and the exact answers
 *
 * Server code only. It hands each record to the visit book (server/visits), a
 * small program on our own server, beside the library but apart from it. The
 * owner reads it on /review (app/api/review/route.ts).
 *
 * THE SEARCH NEVER WAITS FOR IT AND NEVER NEEDS IT. A record leaves after the
 * visitor has the answer. If the visit book is slow, full or not there, the
 * record is lost, one short line stands in the log, and nobody notices.
 *
 * No name, no e-mail address and no internet address is kept. The address goes
 * to our own server together with the browser's name, only to be turned into a
 * mark that holds for one day (server/visits/visits.py); neither is stored.
 *
 * Not kept at all: whoever switched it off on /privacy, whoever's browser says
 * "do not track me", and robots.
 */
import { after } from "next/server";
import { librarySettings } from "@/app/lib/01-library-door";
import { PRIVATE_COOKIE, REVIEW_COOKIE, type ActKind, type ActShelf } from "@/app/lib/41-tell";

/** Who is there, as far as the visit book may know it. */
export interface Visitor {
  /** Address and browser: turned into a mark of the day on our server, then forgotten. */
  who: string;
  /** Two letters, from Vercel. */
  country: string | null;
  /** "Phone · Android" */
  device: string;
  /** Signed in to /review: the owner. */
  own: boolean;
}

export interface KeptTopic {
  name: string;
  side: "understanding" | "practice";
}

export type VisitRecord =
  | { what: "page"; page: string; came_from: string | null }
  | { what: "act"; id: string; shelf: ActShelf; act: ActKind; nr: number | null }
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

const cookie = (headers: Headers, name: string): string | null =>
  headers.get("cookie")?.split(/;\s*/).find((pair) => pair.startsWith(`${name}=`))?.slice(name.length + 1) || null;

/** The kind of device and its system, nothing finer. */
export function deviceName(browser: string): string {
  if (/iPhone|iPod/.test(browser)) return "Phone · iPhone";
  if (/iPad/.test(browser)) return "Tablet · iPad";
  if (/Android/.test(browser)) return `${/Mobile/.test(browser) ? "Phone" : "Tablet"} · Android`;
  if (/Windows/.test(browser)) return "Computer · Windows";
  if (/CrOS/.test(browser)) return "Computer · Chromebook";
  // An iPad says it is a Mac.
  if (/Macintosh/.test(browser)) return "Computer or iPad · Apple";
  if (/Linux/.test(browser)) return "Computer · Linux";
  return "Other";
}

/** The visitor, or null when nothing may be kept. */
export function visitorOf(headers: Headers): Visitor | null {
  const browser = headers.get("user-agent") ?? "";
  const address = headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "";
  const site = headers.get("sec-fetch-site");
  if (!browser || ROBOTS.test(browser) || (site && site !== "same-origin")) return null;
  if (cookie(headers, PRIVATE_COOKIE)) return null;
  const own = cookie(headers, REVIEW_COOKIE) !== null;
  // The owner's own questions are kept in any case: signing in to /review asks for it.
  if (!own && (headers.get("sec-gpc") === "1" || headers.get("dnt") === "1")) return null;
  const country = headers.get("x-vercel-ip-country") ?? "";
  return {
    who: `${address}|${browser}`.slice(0, 600),
    country: /^[A-Z]{2}$/.test(country) ? country : null,
    device: deviceName(browser),
    own,
  };
}

const SAVE_TIMEOUT_MS = 6_000;
/** Until the visit book is on the server, or while its address is closed, it is asked only now and then. */
const NOT_THERE_FOR_MS = 5 * 60 * 1000;
let notThereUntil = 0;

/** PostgreSQL cannot store a zero character or half a letter; everything else stays as it is. */
const storable = (_key: string, value: unknown): unknown =>
  typeof value === "string" ? value.replace(/[\u0000\p{Cs}]/gu, "\uFFFD") : value;

/** Hands one record over. Never throws, and logs a short code only: no question, no address. */
export async function save(visitor: Visitor, record: VisitRecord): Promise<void> {
  const door = librarySettings();
  if (!door || Date.now() < notThereUntil) return;
  let code = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const reply = await fetch(`${door.url}/visits/save`, {
        method: "POST",
        headers: { Authorization: `Bearer ${door.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...visitor, ...record }, storable),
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

/* ── what the browser may tell (app/api/visit/route.ts) ───────────────────── */

const PAGE = /^\/[\w\-./%]{0,150}$/;
const SITE = /^[a-z0-9][a-z0-9.-]{1,99}$/;
const ID = /^[\w-]{8,64}$/;
const SHELVES: readonly ActShelf[] = ["prabhupada", "dig", "acharyas"];
const ACTS: readonly ActKind[] = ["seen", "reach", "whole", "read", "open", "copy"];

/** A record from a browser, checked field by field; null when it is not one. */
export function readTold(body: string): VisitRecord | null {
  let told: Record<string, unknown>;
  try {
    told = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!told || typeof told !== "object") return null;
  const { page, from, id, shelf, act, nr } = told;
  if (typeof page === "string") {
    if (!PAGE.test(page) || page.startsWith("/review")) return null;
    return { what: "page", page, came_from: typeof from === "string" && SITE.test(from) ? from : null };
  }
  if (typeof id !== "string" || !ID.test(id)) return null;
  const knownShelf = SHELVES.find((name) => name === shelf);
  const knownAct = ACTS.find((name) => name === act);
  if (!knownShelf || !knownAct) return null;
  const number = typeof nr === "number" && Number.isInteger(nr) && nr > 0 && nr <= 2000 ? nr : null;
  return { what: "act", id, shelf: knownShelf, act: knownAct, nr: number };
}

/** For tests. */
export function forgetNotThere(): void {
  notThereUntil = 0;
}
