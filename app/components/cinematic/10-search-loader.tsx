/**
 * 10-search-loader.tsx — The Searching screen: a sunrise under the question
 *
 * Designs: docs/redesign/designs/Searching.dc.html and PhoneSearching.dc.html.
 * The owner asked for one simple, quiet picture in place of the steps, the
 * counts and the walk through the disciplic succession: the devotee's own
 * question, the first light of a sunrise behind a hill, the word "Searching",
 * and Cancel. Nothing else is shown. It names no books, so the search in the
 * previous ācāryas' books can use the same screen.
 *
 * The sun is honest. It stands low while the question is being understood and
 * rises only when a real SSE stage event arrives (understood → searching →
 * reranking → verifying / weaving); it stands fully up only when the result has
 * landed (`done`). Between two events its light breathes slowly, which says
 * "working" and claims nothing. There is no timer. If the stream is unavailable
 * (plain-fetch fallback) the sun simply waits low until the answer arrives.
 *
 * Accessibility: the real steps are still there for a screen reader — one
 * narrow live region announces the step, and one progressbar carries a single
 * clamped, monotonic integer that reaches 100 only after the result has landed.
 * Under reduced motion the sun is up from the start and nothing moves.
 */
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { SearchStageEvent, SearchStageKey } from "@/app/lib/types/01-search";
import {
  advanceLoaderPercent,
  clampLoaderPercent,
  SEARCH_LOADER_INITIAL_PERCENT,
} from "@/app/lib/26-search-loader-model";

/** Spoken to screen readers only; the screen itself shows one word. */
const STEPS = [
  "Understanding your question",
  "Searching the library",
  "Weighing every passage",
  "Checking each quote against its source",
] as const;

/** Which step each real pipeline stage belongs to. */
const STEP_OF_STAGE: Record<SearchStageKey, number> = {
  understood: 0,
  searching: 1,
  reranking: 2,
  verifying: 3,
  weaving: 3,
};

/** A long question is set smaller, so it always stands above the hill. */
function questionSize(q: string): "short" | "medium" | "long" | "full" {
  if (q.length <= 60) return "short";
  if (q.length <= 140) return "medium";
  if (q.length <= 300) return "long";
  return "full";
}

export default function SearchLoader({
  q,
  stage,
  done,
}: {
  q: string;
  /** Latest validated SSE event; null while SSE is unavailable or starting. */
  stage: SearchStageEvent | null;
  /** True only after the result has landed. */
  done: boolean;
}) {
  const [progressPercent, setProgressPercent] = useState(SEARCH_LOADER_INITIAL_PERCENT);

  const targetPercent = clampLoaderPercent(stage?.pct ?? SEARCH_LOADER_INITIAL_PERCENT, done);

  // One monotonic integer: it never moves backwards and never shows 100 early.
  useEffect(() => {
    setProgressPercent((current) => advanceLoaderPercent(current, targetPercent, done));
  }, [targetPercent, done]);

  useEffect(() => {
    setProgressPercent(SEARCH_LOADER_INITIAL_PERCENT);
  }, [q]);

  const visiblePercent = done ? 100 : progressPercent;
  const activeIndex = stage ? STEP_OF_STAGE[stage.stage] : 0;

  return (
    <div
      className="asp-searching"
      data-done={done ? "true" : "false"}
      style={{ "--sun-up": visiblePercent / 100 } as CSSProperties}
    >
      <div className="asp-searching-inner">
        <div aria-hidden="true" className="asp-sun">
          <div className="asp-sun-rise">
            <span className="asp-sun-glow" />
          </div>
          <span className="asp-sun-hill"><i /></span>
          <span className="asp-sun-edge"><i /></span>
        </div>

        <div className="asp-searching-top">
          <Link className="asp-searching-cancel" href="/?entrance=0">Cancel</Link>
        </div>

        <main className="asp-searching-main">
          <h1 className="asp-searching-q" data-size={questionSize(q)}>{q}</h1>
        </main>

        <p className="asp-searching-word" aria-hidden="true">Searching</p>

        <p id="search-loader-status" className="asp-sr" role="status" aria-live="polite" aria-atomic="true">
          {done ? "Your answer is ready." : STEPS[activeIndex]}
        </p>
        <div
          className="asp-sr"
          role="progressbar"
          aria-label="Search progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={visiblePercent}
          aria-valuetext={`${visiblePercent}% complete`}
        />
      </div>

      <style jsx>{`
        /* Kept beside the component for the loader contract (tests/search-loader.test.ts):
           a full-height, scrollable, safe-area-aware sheet that respects short
           screens and reduced motion. The look itself lives in app/redesign.css. */
        .asp-searching {
          height: 100dvh;
          overflow-y: auto;
          scroll-padding-top: env(safe-area-inset-top);
        }
        @media (max-height: 640px) {
          .asp-searching :global(.asp-searching-main) { padding-bottom: 12px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .asp-searching { transition: none; }
        }
      `}</style>
    </div>
  );
}
