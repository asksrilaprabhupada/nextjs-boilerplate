/**
 * 07-search-report.tsx — "How this search went": one quiet line under an answer
 *
 * Closed, it says how long the search took and whether a step was missing.
 * Opened, it lists the steps in plain words, and one button copies them, so that
 * a slow or incomplete search can be shown to whoever looks after the website.
 * The words are made in app/lib/39-search-report.ts.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { reportCopyText, reportLines, reportMeaning, reportSummary } from "@/app/lib/39-search-report";
import type { SearchReport } from "@/app/lib/types/01-search";

const MARKS = { done: "✓", missing: "!", not_needed: "–" } as const;
const COPIED_MS = 2_500;

export default function SearchReportLine({
  report,
  question,
  requestId,
}: {
  report?: SearchReport;
  question: string;
  requestId?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (!report) return null;

  const meaning = reportMeaning(report);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportCopyText(report, question, requestId));
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // Without the clipboard the lines can still be selected by hand.
    }
  };

  return (
    <details className="asp-report" data-missing={meaning ? "" : undefined}>
      <summary>How this search went <span>{reportSummary(report)}</span></summary>
      <ul>
        {reportLines(report).map((line) => (
          <li key={line.key} data-state={line.state}>
            <span aria-hidden="true" className="asp-report-mark">{MARKS[line.state]}</span>
            <span><strong>{line.name}</strong> {line.text}</span>
            <span className="asp-report-time">{line.time}</span>
          </li>
        ))}
      </ul>
      {meaning && <p>{meaning}</p>}
      <button type="button" className="asp-btn-ghost" onClick={copy}>
        <span aria-live="polite">{copied ? "Copied" : "Copy this report"}</span>
      </button>
    </details>
  );
}
