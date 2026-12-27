/**
 * 28-count-up.tsx — A number that counts up to its true value when it is seen
 *
 * The served page and a screen reader always have the true number. While its
 * part of the page waits below the window it stands at 0; when it comes into
 * view it runs up once, quickly at first and slower at the end. With reduced
 * motion, or if the part is already in view, the true number simply stands.
 */
"use client";

import { useEffect, useRef } from "react";

export const COUNTING_MS = 1_900;
const COUNTING_SMALL_MS = 700;

export default function CountUp({ value, waiting, delay = 0 }: { value: number; waiting: boolean; delay?: number }) {
  const shown = useRef<HTMLSpanElement>(null);
  const hasWaited = useRef(false);
  const full = value.toLocaleString("en-US");

  useEffect(() => {
    const el = shown.current;
    if (!el) return;
    if (waiting) {
      hasWaited.current = true;
      el.textContent = "0";
      return;
    }
    if (!hasWaited.current) return;
    hasWaited.current = false;
    const long = value < 10 ? COUNTING_SMALL_MS : COUNTING_MS;
    const start = performance.now() + delay;
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - start) / long));
      el.textContent = Math.round(value * (1 - (1 - part) ** 3)).toLocaleString("en-US");
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = full;
    };
  }, [waiting, value, delay, full]);

  return (
    <>
      <span className="asp-sr">{full}</span>
      <span aria-hidden="true" ref={shown}>{full}</span>
    </>
  );
}
