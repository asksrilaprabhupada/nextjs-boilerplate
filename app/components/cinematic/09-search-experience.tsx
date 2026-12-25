/**
 * 09-search-experience.tsx — Live Search Experience (client orchestrator)
 *
 * The destination of the home page's search. Opens the /api/search SSE stream
 * for the question in `q`, drives the Searching screen from real pipeline stage
 * events, then shows the Answer (cinematic redesign: dark band with "You
 * asked" and the devotee's own question, the two faces that lead to the ācāryas,
 * then the passages from components/results/01-narrative-response). Dig Deeper
 * opens as its own screen from the answer's card (05-use-dig-deeper). How a
 * question is asked once, for this page and for Advanced, and how the answer is
 * kept is app/lib/38-answer-store.ts. It never falls back to sample verses, and
 * nothing here is written by a model: the old "Ask next" suggestions
 * (planner-written questions) are no longer shown.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SiteHeader from "./11-site-header";
import SiteFooter from "./12-site-footer";
import SearchLoader from "./10-search-loader";
import BooksTab from "./18-books-tab";
import HeaderSearch from "./29-header-search";
import NarrativeResponse, { FIRST_VIEW, type AnswerView } from "../results/01-narrative-response";
import IncompleteSearchWarning from "../results/02-incomplete-search-warning";
import HisDigDeeper from "../results/03-cinematic-dig-deeper";
import SearchFailure from "../results/05-search-failure";
import { useAnswerStream } from "@/app/hooks/02-use-answer-stream";
import { useDigDeeper } from "@/app/hooks/05-use-dig-deeper";
import { answerSearchParams, buildSearchHref } from "@/app/lib/22-search-navigation";
import { askQuestion } from "@/app/lib/38-answer-store";
import type { SearchResults } from "@/app/lib/types/01-search";

export default function SearchExperience({ q }: { q: string }) {
  const router = useRouter();
  // One request brings his answer and the ācāryas' passages, so Advanced opens at once.
  const { phase, failureKind, stage, answer: results, searchingAgain, again } =
    useAnswerStream<SearchResults>(answerSearchParams(q));
  const dig = useDigDeeper();
  const [view, setView] = useState<AnswerView>(FIRST_VIEW);

  const onSearch = useCallback(
    (next: string) => {
      const trimmed = next.trim();
      if (!trimmed) return;
      askQuestion(trimmed);
      router.push(buildSearchHref(trimmed));
    },
    [router],
  );

  // A new search starts at the top; an answer waits for its reader there.
  useEffect(() => {
    if (phase === "loading") window.scrollTo({ top: 0 });
  }, [phase, q]);

  const showAnswer = (phase === "ready" || phase === "completing") && !!results;

  if (showAnswer && results && dig.open) {
    return <HisDigDeeper key={results.query} q={results.query || q} results={results} initialChoice={dig.choice} onBack={dig.close} />;
  }

  return (
    <div className="asp-page search-experience">
      {(phase === "loading" || phase === "completing") && (
        <SearchLoader q={q} stage={stage} done={phase === "completing"} />
      )}

      {phase === "error" && (
        <>
          <section className="asp-dark" aria-label="Your question">
            <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
            <SiteHeader />
            <div className="asp-answer-head asp-sec">
              <p className="asp-eyebrow">You asked</p>
              <h1 className="asp-answer-q">{q}</h1>
            </div>
            <div aria-hidden="true" className="asp-answer-fade" />
          </section>
          <main className="asp-answer-main asp-sec">
            <SearchFailure q={q} kind={failureKind} onRetry={again} />
          </main>
          <SiteFooter />
        </>
      )}

      {showAnswer && results && (
        <>
          <section className="asp-dark" aria-label="Your question">
            <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
            <div aria-hidden="true" className="asp-answer-glow-gold asp-drift" />
            <div aria-hidden="true" className="asp-answer-glow-violet asp-drift" />
            <div aria-hidden="true" className="asp-answer-glow-phone" />
            <div aria-hidden="true" className="asp-grain asp-grain-10" />

            <SiteHeader right={<HeaderSearch id="asp-q-answer" />} />

            <div className="asp-answer-head asp-sec">
              {/* The devotee's own question. There is no AI title. */}
              <p className="asp-eyebrow asp-rise">You asked</p>
              <h1 className="asp-answer-q asp-rise" style={{ animationDelay: "100ms" }}>{results.query || q}</h1>

              <BooksTab showing="prabhupada" q={results.query || q} />

              {/* A partial answer must announce itself before any teaching text. */}
              <div className="asp-answer-warning">
                <IncompleteSearchWarning
                  sources={results.degradedSources ?? []}
                  degraded={results.degraded && results.passages.length === 0}
                  rankingUnavailable={results.rankingUnavailable ?? false}
                  onAgain={again}
                  searching={searchingAgain}
                />
              </div>
            </div>
            <div aria-hidden="true" className="asp-answer-fade" />
          </section>

          <NarrativeResponse
            results={results}
            view={view}
            onView={setView}
            onSearch={onSearch}
            onOpenDigDeeper={dig.show}
          />

          <SiteFooter />
        </>
      )}
    </div>
  );
}
