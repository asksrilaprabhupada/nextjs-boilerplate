/**
 * 07-use-other-side.ts — The answer of the other side, for Dig Deeper
 *
 * One search brings both answers, so the window finds the other side in the tab's
 * own store (app/lib/38-answer-store.ts) and nothing is searched again. Only when
 * it is not there, because that search failed or the page was opened on a link, is
 * it asked for: at the moment somebody wants to see it (`wanted`).
 */
"use client";

import { useAnswerStream, type AnswerStream } from "./02-use-answer-stream";
import { partParams, read } from "@/app/lib/38-answer-store";

/** The answer of one side, or why there is none. */
export interface ShelfState<T> {
  answer: T | null;
  state: "there" | "coming" | "failed";
  /** Search this side again, where that is possible. */
  again?: () => void;
}

export function shelfState<T>({ phase, again }: Pick<AnswerStream<object>, "phase" | "again">, answer: T | null): ShelfState<T> {
  if (phase === "error") return { answer: null, state: "failed", again };
  return { answer, state: answer && phase !== "loading" ? "there" : "coming" };
}

/**
 * @param whole the query string for the whole message on that side
 * @param question the completed form of the one question that is open, of a message with several
 */
export function useOtherSide<T extends object>(whole: string, question: string | undefined, wanted: boolean): ShelfState<T> {
  // The answers of a message's questions are known once the message's own answer was read.
  if (question) read(whole);
  const stream = useAnswerStream<T>(question ? partParams(whole, question) : whole, false, wanted);
  return shelfState(stream, stream.answer);
}
