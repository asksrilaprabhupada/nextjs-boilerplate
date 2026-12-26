/**
 * 05-use-dig-deeper.ts — Dig Deeper as a screen of its own, over an answer
 *
 * It stands at #dig-deeper of the same page, so the phone's Back (or a swipe)
 * returns to the answer, to the very place where the reader was. Used by Śrīla
 * Prabhupāda's answer and by the ācāryas' page.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NO_SHELF_CHOICE, type ShelfChoice } from "@/app/lib/48-shelf-filters";

const DIG_HASH = "#dig-deeper";
const here = () => `${window.location.pathname}${window.location.search}`;

export interface DigDeeperScreen {
  open: boolean;
  /** What is ticked when it opens. */
  choice: ShelfChoice;
  show: (choice?: ShelfChoice) => void;
  close: () => void;
}

export function useDigDeeper(): DigDeeperScreen {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ShelfChoice>(NO_SHELF_CHOICE);
  const place = useRef(0);
  const pushed = useRef(false);
  const wasOpen = useRef(true);

  const goBackToPlace = () => {
    const y = place.current;
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" }));
  };

  useEffect(() => {
    const sync = () => {
      const isOpen = window.location.hash === DIG_HASH;
      setOpen(isOpen);
      // Any other step back on this page is not ours (06-use-open-question).
      if (!isOpen && wasOpen.current) {
        pushed.current = false;
        goBackToPlace();
      }
      wasOpen.current = isOpen;
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  const show = useCallback((ticked: ShelfChoice = NO_SHELF_CHOICE) => {
    place.current = window.scrollY;
    setChoice(ticked);
    if (window.location.hash !== DIG_HASH) {
      window.history.pushState(window.history.state, "", `${here()}${DIG_HASH}`);
      pushed.current = true;
    }
    wasOpen.current = true;
    setOpen(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const close = useCallback(() => {
    if (window.location.hash === DIG_HASH && pushed.current) {
      // We added this step to the history, so one step back is the answer.
      pushed.current = false;
      window.history.back();
      return;
    }
    // Arrived straight on #dig-deeper (a reload): take it out of the address in place.
    if (window.location.hash === DIG_HASH) window.history.replaceState(window.history.state, "", here());
    wasOpen.current = false;
    setOpen(false);
    goBackToPlace();
  }, []);

  return { open, choice, show, close };
}
