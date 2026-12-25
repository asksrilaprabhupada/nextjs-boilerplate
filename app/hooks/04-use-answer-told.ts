/**
 * 04-use-answer-told.ts — Says that an answer is on the screen
 *
 * Give what it returns to the element around the answer. It marks the answer
 * for the listener (app/components/visits/01-visit-teller.tsx), tells the visit
 * book once that this answer was seen, and, when the reader leaves or puts the
 * page away, the number of the furthest passage that came onto the screen.
 * An answer shown again from the tab's own memory is not a new question.
 */
"use client";

import { useEffect, useRef } from "react";
import { tellAct, type ActShelf } from "@/app/lib/41-tell";

/** @param count changes when passages are added, so that the new ones are watched too */
export function useAnswerTold<T extends HTMLElement>(shelf: ActShelf, id: string | undefined, count: number) {
  const ref = useRef<T>(null);
  const furthest = useRef(0);

  useEffect(() => { furthest.current = 0; }, [id]);

  useEffect(() => {
    const part = ref.current;
    if (!part || !id) return;
    const look = () => {
      if (document.visibilityState === "visible") tellAct(id, shelf, "seen");
      else leave();
    };
    const leave = () => {
      if (furthest.current > 0) tellAct(id, shelf, "reach", furthest.current);
    };
    look();
    document.addEventListener("visibilitychange", look);

    let watcher: IntersectionObserver | null = null;
    // Dig Deeper can be sorted and filtered, so a furthest line would say nothing there.
    if (shelf !== "dig" && typeof IntersectionObserver !== "undefined") {
      watcher = new IntersectionObserver((entries) => {
        for (const { isIntersecting, target } of entries) {
          if (isIntersecting) furthest.current = Math.max(furthest.current, Number((target as HTMLElement).dataset.nr) || 0);
        }
      }, { rootMargin: "0px 0px -25% 0px" });
      for (const passage of part.querySelectorAll("[data-nr]")) watcher.observe(passage);
    }
    return () => {
      document.removeEventListener("visibilitychange", look);
      watcher?.disconnect();
      leave();
    };
  }, [shelf, id, count]);

  return { ref, "data-answer": id, "data-shelf": shelf };
}
