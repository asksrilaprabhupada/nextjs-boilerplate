/**
 * 03-use-seen.ts — Has this part of the page been seen yet?
 *
 * For parts that rise or count when the visitor first scrolls to them. The
 * served page always shows everything in its final state; only a part that is
 * still below the window when the page starts is asked to wait, and only when
 * the visitor has not asked for less motion. Without JavaScript, without an
 * IntersectionObserver or with reduced motion nothing ever waits.
 */
"use client";

import { useEffect, useRef, useState } from "react";

export function wantsLessMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * `waiting`: true from the start until the part is first seen.
 * `inView`: true while a piece of it stands in the window.
 */
export function useSeen<T extends HTMLElement>(threshold = 0.18) {
  const ref = useRef<T>(null);
  const [waiting, setWaiting] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const part = ref.current;
    if (!part || typeof IntersectionObserver === "undefined") return;
    const calm = wantsLessMotion();
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const here = entry.isIntersecting;
        setInView(here);
        if (first && !here && !calm && entry.boundingClientRect.top > 0) setWaiting(true);
        if (here) setWaiting(false);
        first = false;
      },
      // A part taller than the window can never show a share of itself.
      { threshold: [0, Math.min(threshold, 1)], rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(part);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, waiting, inView };
}
