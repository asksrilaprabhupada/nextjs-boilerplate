/**
 * 38-answer-store.ts — One question is searched once.
 *
 * Both pages that show an answer (Śrīla Prabhupāda's words and Advanced) read it
 * here. A question goes to /api/search in ONE request that brings both answers,
 * each as soon as it is ready. The request belongs to the tab and not to a page,
 * so walking from one page to the other neither stops it nor begins a new one.
 *
 * An answer that came is kept: in memory, and in the tab's own storage, so that
 * a reload, the Back button, or a phone that put the tab to sleep shows it again
 * at once. An answer with a missing step is kept too; `ask(…, { again: true })`
 * searches anew while the old answer stays. The storage is the visitor's own
 * browser, this tab only, and it is gone when the tab is closed.
 *
 * A message with several questions comes back as one answer that holds an answer
 * for each of them. Each of those is known here under its own question too, as if
 * it had been asked alone, so a page opens, filters or repeats it like any other.
 *
 * No React here: app/hooks/02-use-answer-stream.ts connects it to a page.
 */
import { answerSearchParams } from "@/app/lib/22-search-navigation";
import { advanceSearchStage, parseSearchStageEvent } from "@/app/lib/25-search-stage-events";
import { advancedSearchParams, readFilterChoice } from "@/app/lib/33-advanced-address";
import { holdsSeveral, type SearchStageEvent, type SeveralAnswers } from "@/app/lib/types/01-search";

/** The server itself gives up after 60 s (maxDuration in app/api/search/route.ts). */
export const TIMEOUT_MS = 70_000;
/** The answer is there: the Searching screen, its sun fully up, fades away over it for this long. */
export const COMPLETION_HOLD_MS = 250;

/** Why there is no answer: each case earns different honest words. */
export type FailureKind = "dropped" | "server" | "timeout";

export interface AnswerState {
  status: "searching" | "landed" | "ready" | "failed";
  stage: SearchStageEvent | null;
  failure: FailureKind | null;
  /** While a question is searched again, this is still the answer from before. */
  answer: object | null;
}

export const SEARCHING: AnswerState = Object.freeze({ status: "searching", stage: null, failure: null, answer: null });

/* ── what is known, and who wants to hear of it ───────────────────────────── */

/** Two for a question, and two for each question of a message with several; older ones make room. */
const KEPT_IN_MEMORY = 48;
const known = new Map<string, AnswerState>();
const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function put(params: string, state: AnswerState): void {
  known.delete(params);
  known.set(params, state);
  for (const [old, { status }] of known) {
    if (known.size <= KEPT_IN_MEMORY) break;
    if (status !== "searching" && old !== params) known.delete(old);
  }
  for (const listener of [...listeners]) listener();
}

/** What is known about this question; undefined when it was never asked in this tab. */
export function read(params: string): AnswerState | undefined {
  const state = known.get(params);
  if (state) return state;
  const answer = readStored(params);
  if (!answer) return undefined;
  known.set(params, ready(answer));
  knowEachQuestion(params, answer);
  return known.get(params);
}

const ready = (answer: object): AnswerState => ({ status: "ready", stage: null, failure: null, answer });

/** What one question of a message is known under: the same shelf and filters, answered as one question. */
export function partParams(params: string, question: string): string {
  const whole = new URLSearchParams(params);
  return whole.has("shelf")
    ? advancedSearchParams(question, readFilterChoice(whole), { one: true })
    : answerSearchParams(question, { one: true });
}

function knowEachQuestion(params: string, answer: object | SeveralAnswers<object>): void {
  if (!holdsSeveral(answer)) return;
  for (const { question, answer: own } of answer.several) {
    const key = partParams(params, question);
    if (own) known.set(key, ready(own));
    // Unless it was asked again since, and answered.
    else if (!read(key)) known.set(key, { ...SEARCHING, status: "failed", failure: "server" });
  }
}

/* ── the tab's own storage ────────────────────────────────────────────────── */

/** The number changes when an old answer could no longer be shown by the page. */
const STORE = "asp-answer-2:";
const STORE_LIST = "asp-answers-2";
const KEPT_IN_TAB = 8;
const KEPT_FOR_MS = 12 * 60 * 60 * 1000;

type StoredList = [params: string, at: number][];

function storedList(): StoredList {
  const list: unknown = JSON.parse(sessionStorage.getItem(STORE_LIST) ?? "[]");
  return Array.isArray(list) ? (list as StoredList) : [];
}

function readStored(params: string): object | null {
  if (typeof window === "undefined") return null;
  try {
    const at = storedList().find(([p]) => p === params)?.[1];
    if (!at || Date.now() - at > KEPT_FOR_MS) return null;
    const answer: unknown = JSON.parse(sessionStorage.getItem(STORE + params) ?? "null");
    return answer && typeof answer === "object" ? answer : null;
  } catch {
    return null; // Storage switched off, or not ours.
  }
}

/** Newest last. When there is no room, the oldest answers go first. */
function store(params: string, answer: object): void {
  try {
    const list = storedList().filter(([p]) => p !== params);
    const text = JSON.stringify(answer);
    const dropOldest = (): boolean => {
      const oldest = list.shift();
      if (oldest) sessionStorage.removeItem(STORE + oldest[0]);
      return !!oldest;
    };
    while (list.length >= KEPT_IN_TAB) dropOldest();
    for (;;) {
      try {
        sessionStorage.setItem(STORE + params, text);
        list.push([params, Date.now()]);
        break;
      } catch {
        sessionStorage.removeItem(STORE + params);
        if (!dropOldest()) break;
      }
    }
    sessionStorage.setItem(STORE_LIST, JSON.stringify(list));
  } catch {
    // Without storage the answers still live in memory.
  }
}

/**
 * Runs in app/layout.tsx before the first paint: when the answer of a reloaded
 * page is kept in this tab, <html data-kept> keeps the Searching screen (which
 * the server cannot help sending) out of sight for the moment until it is read.
 */
export const KEPT_ANSWER_SCRIPT = `(function(){try{if(location.pathname!=='/search')return;var p=new URLSearchParams(location.search),q=(p.get('q')||'').trim();if(q&&sessionStorage.getItem(${JSON.stringify(STORE)}+'q='+encodeURIComponent(q)+(p.get('one')==='1'?'&one=1':'')))document.documentElement.setAttribute('data-kept','')}catch(e){}})();`;

/* ── asking ───────────────────────────────────────────────────────────────── */

/** An answer on its way: which question it belongs to, and the events that bring it or its failure. */
interface Expected { params: string; result: string; failure: string }

const patch = (params: string, change: Partial<AnswerState>): void =>
  put(params, { ...(known.get(params) ?? SEARCHING), ...change });

function finish(params: string, answer: object): void {
  store(params, answer);
  knowEachQuestion(params, answer);
  if (known.get(params)?.answer) {
    patch(params, { status: "ready", answer });
    return;
  }
  patch(params, { status: "landed", answer });
  setTimeout(() => {
    if (known.get(params)?.status === "landed") patch(params, { status: "ready" });
  }, COMPLETION_HOLD_MS);
}

function fail(params: string, failure: FailureKind): void {
  // Searched again in vain: the answer from before is still an answer.
  if (known.get(params)?.answer) patch(params, { status: "ready" });
  else patch(params, { status: "failed", failure });
}

/** The same question as one plain request, for a browser or a network without streams. */
async function fetchPlain(params: string): Promise<void> {
  try {
    const response = await fetch(`/api/search?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as { error?: string } | null;
    if (!data || data.error) throw new Error(data?.error ?? "no answer");
    finish(params, data);
  } catch (err) {
    console.error("[search] plain request failed:", err);
    fail(params, "server");
  }
}

/**
 * Follows one stream until every expected answer has come or failed.
 *
 * EventSource reconnects by itself after any drop, which would run the whole
 * search again. So the end is always ours: after the last answer, the explicit
 * `done`, or a drop, the stream is closed. Only a stream that died BEFORE its
 * first event, when nothing expensive has run yet, is worth one plain request.
 */
function follow(address: string, expected: Expected[]): void {
  const waiting = new Set(expected);
  if (typeof EventSource === "undefined") {
    for (const { params } of waiting) void fetchPlain(params);
    return;
  }

  const stream = new EventSource(address);
  let began = false;
  const close = (): void => {
    waiting.clear();
    clearTimeout(limit);
    stream.close();
  };
  const settle = (one: Expected, end: () => void): void => {
    if (!waiting.delete(one)) return;
    end();
    if (waiting.size === 0) close();
  };
  const failAll = (kind: FailureKind): void => {
    for (const one of [...waiting]) settle(one, () => fail(one.params, kind));
    close();
  };
  const limit = setTimeout(() => {
    console.error(`[search] no answer within ${TIMEOUT_MS / 1000}s`);
    failAll("timeout");
  }, TIMEOUT_MS);

  stream.addEventListener("stage", (e) => {
    try {
      const incoming = parseSearchStageEvent(JSON.parse((e as MessageEvent).data));
      if (!incoming) return;
      began = true;
      for (const { params } of waiting) {
        patch(params, { stage: advanceSearchStage(known.get(params)?.stage ?? null, incoming) });
      }
    } catch { /* malformed frame */ }
  });
  for (const one of expected) {
    stream.addEventListener(one.result, (e) => {
      began = true;
      settle(one, () => {
        try {
          finish(one.params, JSON.parse((e as MessageEvent).data) as object);
        } catch {
          fail(one.params, "server");
        }
      });
    });
    stream.addEventListener(one.failure, () => {
      began = true;
      settle(one, () => fail(one.params, "server"));
    });
  }
  stream.addEventListener("done", () => failAll("dropped"));
  stream.onerror = () => {
    if (waiting.size === 0) return;
    if (began) {
      // The search was running; asking again would double its cost and hide the real error.
      console.error("[search] stream dropped before every answer came");
      failAll("dropped");
      return;
    }
    console.warn("[search] no stream — one plain request instead");
    const all = [...waiting];
    close();
    for (const { params } of all) void fetchPlain(params);
  };
}

/** Both shelves' params for this question, when these ask for a whole shelf and not for a filtered one. */
function bothShelves(params: string): { his: string; theirs: string } | null {
  const given = new URLSearchParams(params);
  const question = given.get("q") ?? "";
  const place = { one: given.has("one") };
  const his = answerSearchParams(question, place);
  const theirs = advancedSearchParams(question, undefined, place);
  return params === his || params === theirs ? { his, theirs } : null;
}

const isThere = (params: string): boolean => {
  const status = read(params)?.status;
  return status !== undefined && status !== "failed";
};

/**
 * Searches, unless the answer is there or already on its way. The first time a
 * question is asked, both shelves are searched in one request.
 */
export function ask(params: string, { again = false, alone = false } = {}): void {
  const now = read(params);
  if (now?.status === "searching" || (isThere(params) && !again)) return;

  const both = bothShelves(params);
  if (both && !alone && !now?.answer) {
    const { his, theirs } = both;
    if (!isThere(his) && !isThere(theirs)) {
      put(his, SEARCHING);
      put(theirs, SEARCHING);
      follow(`/api/search?${his}&both=1&stream=1`, [
        { params: his, result: "result", failure: "failure" },
        { params: theirs, result: "acharyas", failure: "acharyas_failure" },
      ]);
      return;
    }
  }
  put(params, { ...SEARCHING, answer: now?.answer ?? null });
  follow(`/api/search?${params}&stream=1`, [{ params, result: "result", failure: "failure" }]);
}

/** Called the moment a question is sent off, so that the search does not wait for the next page. */
export function askQuestion(question: string): void {
  if (question.trim()) ask(answerSearchParams(question));
}

const WARM_FOR_MS = 4 * 60 * 1000;
let warmedAt = -Infinity;

/** Wakes the search up while the visitor is still typing. Sends no question; a failure does not matter. */
export function warmUp(): void {
  if (performance.now() - warmedAt < WARM_FOR_MS) return;
  warmedAt = performance.now();
  fetch("/api/search?warm=1").catch(() => undefined);
}

/** For tests. */
export function forgetAnswers(): void {
  known.clear();
  warmedAt = -Infinity;
}
