/**
 * 02-use-answer-stream.ts — The answer to one question, for a page.
 *
 * Connects a page to the answers of this tab (app/lib/38-answer-store.ts): asks
 * the question if nobody has asked it yet, and follows it until the answer is
 * there. Leaving the page stops nothing, so an answer is never searched twice.
 */
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ask, read, SEARCHING, subscribe, type AnswerState, type FailureKind } from "@/app/lib/38-answer-store";
import type { SearchStageEvent } from "@/app/lib/types/01-search";

export type { FailureKind };

export type Phase = "loading" | "completing" | "ready" | "error";

export interface AnswerStream<T> {
  phase: Phase;
  failureKind: FailureKind;
  stage: SearchStageEvent | null;
  answer: T | null;
  /** The same question is being searched again; `answer` is still the one from before. */
  searchingAgain: boolean;
  /** Search anew: after a failure, or because a step was missing. */
  again: () => void;
}

const PHASE: Record<AnswerState["status"], Phase> = {
  searching: "loading",
  landed: "completing",
  ready: "ready",
  failed: "error",
};

/**
 * @param params the query string of /api/search, without `stream`
 * @param keepAnswer leave the last answer in place while the next one is searched
 * @param wanted false: only show what is known, and ask nothing
 */
export function useAnswerStream<T extends object>(params: string, keepAnswer = false, wanted = true): AnswerStream<T> {
  const state = useSyncExternalStore(subscribe, () => read(params) ?? SEARCHING, () => SEARCHING);
  const [last, setLast] = useState<object | null>(null);
  if (state.answer && state.answer !== last) setLast(state.answer);

  useEffect(() => {
    if (!wanted) return;
    // The page can read the kept answer from here on (KEPT_ANSWER_SCRIPT).
    document.documentElement.removeAttribute("data-kept");
    ask(params);
  }, [params, wanted]);

  const searchingAgain = state.status === "searching" && state.answer !== null;
  return {
    phase: searchingAgain ? "ready" : PHASE[state.status],
    failureKind: state.failure ?? "timeout",
    stage: state.stage,
    answer: (state.answer ?? (keepAnswer ? last : null)) as T | null,
    searchingAgain,
    again: () => ask(params, { again: true }),
  };
}
