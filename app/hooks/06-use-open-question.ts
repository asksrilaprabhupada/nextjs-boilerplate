/**
 * 06-use-open-question.ts — Which question of a message is open
 *
 * A message with several questions shows a list; one press opens the answer to one
 * of them, a second press closes it (the owner, 26 December 2026). The open one
 * stands in the address (&part=2), so a reload shows it again and the phone's Back
 * returns to the list. Used by Śrīla Prabhupāda's answer and by the ācāryas' page.
 */
"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

/** The heading of the open question, and the lines of the list: where the keyboard goes on. */
export const OPEN_QUESTION_ID = "asp-open-question";
export const questionLineId = (part: number): string => `asp-question-${part}`;

export interface OpenQuestion {
  /** Counted from 1; 0 when the list is shown. */
  part: number;
  show: (part: number) => void;
  close: () => void;
}

export function useOpenQuestion(): OpenQuestion {
  const given = Number(useSearchParams().get("part"));
  const part = Number.isInteger(given) && given > 0 ? given : 0;
  const before = useRef(part);
  const pushed = useRef(false);

  useEffect(() => {
    if (before.current === part) return;
    const id = part > 0 ? OPEN_QUESTION_ID : questionLineId(before.current);
    before.current = part;
    if (part > 0) window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById(id)?.focus({ preventScroll: part > 0 });
  }, [part]);

  return {
    part,
    show: (next) => {
      const address = new URL(window.location.href);
      address.searchParams.set("part", String(next));
      window.history.pushState(null, "", address);
      pushed.current = true;
    },
    close: () => {
      if (pushed.current) {
        // We added this step to the history, so one step back is the list.
        pushed.current = false;
        window.history.back();
        return;
      }
      // Arrived straight at this question: the filters in the address were its own, not the list's.
      const question = new URLSearchParams(window.location.search).get("q") ?? "";
      window.history.replaceState(null, "", `${window.location.pathname}?${new URLSearchParams({ q: question })}`);
    },
  };
}
