/**
 * 02-use-answer-stream.ts — Asks /api/search and follows the answer as it comes.
 *
 * One life cycle for both pages that search (Śrīla Prabhupāda's words and
 * Advanced): open the SSE stream, pass on its real stage events, deliver the
 * result once. A stream that never started earns exactly one plain-fetch retry;
 * a stream that died mid-search is terminal and says so honestly.
 *
 * `prepareAnswer` asks for an answer nobody has opened yet: the ācāryas' passages
 * are searched together with Śrīla Prabhupāda's, so that Advanced opens at once.
 */
"use client";

import { useEffect, useState } from "react";
import { advanceSearchStage, parseSearchStageEvent } from "@/app/lib/25-search-stage-events";
import type { SearchStageEvent } from "@/app/lib/types/01-search";

// A search takes seconds, and the server itself gives up after 60 (maxDuration
// in app/api/search/route.ts). Waiting much longer to say so would be unkind.
const TIMEOUT_MS = 70_000;
const COMPLETION_HOLD_MS = 400;

export type Phase = "loading" | "completing" | "ready" | "error";

/** Why the error card is showing — each case earns different honest copy. */
export type FailureKind = "dropped" | "server" | "timeout";

export interface AnswerStream<T> {
  phase: Phase;
  failureKind: FailureKind;
  stage: SearchStageEvent | null;
  answer: T | null;
  /** The answer was asked for ahead and is on its way: no waiting screen is needed. */
  coming: boolean;
  retry: () => void;
}

/**
 * The last whole answers, in this tab's memory only: going to Advanced and back
 * shows them at once instead of searching (and paying) again. Two for a question.
 */
const RECENT_MAX = 24;
const recent = new Map<string, unknown>();

/** Asked for ahead and not here yet. */
const preparing = new Map<string, Promise<unknown>>();

function remember(params: string, answer: { degraded?: boolean }): void {
  if (answer.degraded) return;
  recent.delete(params);
  recent.set(params, answer);
  if (recent.size > RECENT_MAX) recent.delete(recent.keys().next().value!);
}

/**
 * Search now, for a page that may be opened next. Quiet: a failure or an answer
 * with a missing part is not kept, and the page then searches for itself.
 */
export function prepareAnswer(params: string): void {
  if (recent.has(params) || preparing.has(params)) return;
  const answer = fetch(`/api/search?${params}`)
    .then(async (res) => {
      const data = res.ok ? ((await res.json()) as { error?: string; degraded?: boolean }) : null;
      if (!data || data.error) return null;
      remember(params, data);
      return data;
    })
    .catch(() => null)
    .finally(() => preparing.delete(params));
  preparing.set(params, answer);
}

/**
 * @param params the query string of /api/search, without `stream`
 * @param keepAnswer leave the last answer in place while the next one is searched
 */
export function useAnswerStream<T extends object>(params: string, keepAnswer = false): AnswerStream<T> {
  const [phase, setPhase] = useState<Phase>(() => (recent.has(params) ? "ready" : "loading"));
  const [failureKind, setFailureKind] = useState<FailureKind>("timeout");
  const [stage, setStage] = useState<SearchStageEvent | null>(null);
  const [answer, setAnswer] = useState<T | null>(() => (recent.get(params) as T | undefined) ?? null);
  const [coming, setComing] = useState(() => !recent.has(params) && preparing.has(params));
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    const known = recent.get(params) as T | undefined;
    if (known) {
      setAnswer(known);
      setPhase("ready");
      setComing(false);
      return;
    }
    const prepared = preparing.get(params) as Promise<T | null> | undefined;
    setComing(!!prepared);
    setPhase("loading");
    setStage(null);
    if (!keepAnswer) setAnswer(null);

    let es: EventSource | null = null;
    let settled = false;
    let completionTimer: ReturnType<typeof setTimeout> | null = null;
    // EventSource auto-reconnects on ANY drop, and a naive fallback turns one
    // expensive search into two. A terminal state — result delivered, or an
    // explicit failure frame — is final: close and stop. Only a connection that
    // died BEFORE any stage frame arrived is worth one plain-fetch retry, and
    // only ever one.
    let fellBack = false;

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
      es?.close();
      clearTimeout(timeout);
    };
    const finish = (r: T) => settle(() => {
      remember(params, r);
      setAnswer(r);
      // Keep the completed loader mounted briefly so its one shared value can
      // truthfully show 100 before the ready answer replaces it.
      setPhase("completing");
      completionTimer = setTimeout(() => setPhase("ready"), COMPLETION_HOLD_MS);
    });
    const fail = (kind: FailureKind) => settle(() => {
      setFailureKind(kind);
      setPhase("error");
    });

    const fallbackFetch = async () => {
      if (fellBack) return;
      fellBack = true;
      try {
        const res = await fetch(`/api/search?${params}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as T & { error?: string };
        if (data.error) throw new Error(data.error);
        finish(data);
      } catch (err) {
        console.error("[search] fallback fetch failed:", err);
        fail("server");
      }
    };

    const timeout = setTimeout(() => {
      console.error(`[search] no answer within ${TIMEOUT_MS / 1000}s`);
      fail("timeout");
    }, TIMEOUT_MS);

    const search = () => {
      if (typeof EventSource === "undefined") {
        void fallbackFetch();
        return;
      }
      es = new EventSource(`/api/search?${params}&stream=1`);
      let sawEvent = false;
      es.addEventListener("stage", (e) => {
        try {
          const incoming = parseSearchStageEvent(JSON.parse((e as MessageEvent).data));
          if (incoming) {
            sawEvent = true;
            setStage((current) => advanceSearchStage(current, incoming));
          }
        } catch { /* malformed frame */ }
      });
      es.addEventListener("result", (e) => {
        try {
          finish(JSON.parse((e as MessageEvent).data));
        } catch {
          fail("server");
        }
        // settle() closed the stream; closing again here is a harmless no-op
        // that makes the intent explicit — a delivered result is terminal.
        es?.close();
      });
      es.addEventListener("failure", () => fail("server"));
      es.addEventListener("done", () => es?.close());
      es.onerror = () => {
        if (settled) return;
        es?.close();
        if (sawEvent) {
          // The stream was alive and delivering stages: the search was already
          // running server-side. Re-running it would double the cost and hide
          // the real error, so the drop is terminal.
          console.error("[search] SSE dropped mid-stream — not retrying");
          fail("dropped");
          return;
        }
        // The stream never started, so nothing expensive has run yet — worth
        // one plain fetch, which also serves the no-EventSource path below.
        console.warn("[search] SSE unavailable — one plain-fetch fallback");
        void fallbackFetch();
      };
    };

    if (prepared) {
      void prepared.then((ready) => {
        if (settled) return;
        if (ready) {
          finish(ready);
          return;
        }
        setComing(false);
        search();
      });
    } else {
      search();
    }

    return () => {
      settled = true;
      es?.close();
      clearTimeout(timeout);
      if (completionTimer) clearTimeout(completionTimer);
    };
  }, [params, keepAnswer, retryNonce]);

  return { phase, failureKind, stage, answer, coming, retry: () => setRetryNonce((n) => n + 1) };
}
