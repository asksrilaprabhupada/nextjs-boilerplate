/**
 * 05-use-dig-deeper.ts — Dig Deeper as a window over an answer
 *
 * The page below stays where it is, so closing the window leaves the reader at
 * the very place where they were. It stands at #dig-deeper of the same page: the
 * phone's Back (or a swipe) closes it and does not leave the answer, and a reload
 * shows it again. Used by Śrīla Prabhupāda's answer and by the ācāryas' page.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ShelfChoice } from "@/app/lib/48-shelf-filters";
import type { DigSide, DigStart } from "@/app/lib/50-one-shelf";

const DIG_HASH = "#dig-deeper";
const here = () => `${window.location.pathname}${window.location.search}`;

export interface DigDeeperWindow {
  /** Whose passages it shows; null while it is closed. */
  side: DigSide | null;
  /** What is ticked when it opens. */
  choice?: ShelfChoice;
  show: (start: DigStart) => void;
  turn: (side: DigSide) => void;
  close: () => void;
}

/** @param own the side of this page: a reload opens the window there */
export function useDigDeeper(own: DigSide): DigDeeperWindow {
  const [start, setStart] = useState<DigStart | null>(null);
  const pushed = useRef(false);

  useEffect(() => {
    const sync = () => {
      const open = window.location.hash === DIG_HASH;
      if (!open) pushed.current = false;
      setStart((now) => (open ? now ?? { side: own } : null));
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, [own]);

  const show = useCallback((next: DigStart) => {
    if (window.location.hash !== DIG_HASH) {
      window.history.pushState(window.history.state, "", `${here()}${DIG_HASH}`);
      pushed.current = true;
    }
    setStart(next);
  }, []);

  const turn = useCallback((side: DigSide) => setStart((now) => now && { ...now, side }), []);

  const close = useCallback(() => {
    setStart(null);
    if (window.location.hash !== DIG_HASH) return;
    // We added this step to the history, so one step back is the answer. Arrived
    // straight here (a reload): take it out of the address in place.
    if (pushed.current) window.history.back();
    else window.history.replaceState(window.history.state, "", here());
    pushed.current = false;
  }, []);

  return { side: start?.side ?? null, choice: start?.choice, show, turn, close };
}
