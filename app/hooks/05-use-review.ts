/**
 * 05-use-review.ts — One question to the visit book, for the review page
 *
 * Asks again whenever the question changes and keeps the last answer on the
 * screen until the next one is there. An answer that comes too late is dropped.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { askReview, ReviewError, type ReviewTrouble } from "@/app/lib/43-review";

export interface Asked<T> {
  data: T | null;
  trouble: ReviewTrouble | null;
  loading: boolean;
  again: () => void;
}

/** @param question null: ask nothing yet */
export function useReview<T>(ask: "overview" | "questions" | "one", question: object | null): Asked<T> {
  const key = question && JSON.stringify(question);
  const [times, setTimes] = useState(0);
  const [state, setState] = useState<{ key: string; times: number; data: T | null; trouble: ReviewTrouble | null } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let late = false;
    askReview<T>(ask, JSON.parse(key) as object).then(
      (data) => { if (!late) setState({ key, times, data, trouble: null }); },
      (error: unknown) => {
        if (!late) setState({ key, times, data: null, trouble: error instanceof ReviewError ? error.trouble : "unknown" });
      },
    );
    return () => { late = true; };
  }, [ask, key, times]);

  return {
    data: state?.data ?? null,
    trouble: state?.trouble ?? null,
    loading: key !== null && (state?.key !== key || state.times !== times),
    again: useCallback(() => setTimes((n) => n + 1), []),
  };
}
