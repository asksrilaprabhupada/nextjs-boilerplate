/**
 * 09-search-experience.tsx — Live Search Experience (client orchestrator)
 *
 * The destination of the home page's search. Opens the /api/search SSE stream
 * for the question in `q`, drives the Searching screen from real pipeline stage
 * events, then shows the Answer (cinematic redesign: dark band with "You
 * asked" and the devotee's own question, the wide tab that leads to Advanced,
 * then the passages from components/results/01-narrative-response). Dig Deeper
 * opens as its own screen from the answer's card (#dig-deeper, so the phone's
 * Back returns to the answer). How the answer is asked for and what counts as a
 * failure is app/hooks/02-use-answer-stream.ts. It never falls back to sample
 * verses, and nothing here is written by a model: the old "Ask next"
 * suggestions (planner-written questions) are no longer shown.
 */
"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteHeader from "./11-site-header";
import SiteFooter from "./12-site-footer";
import SearchLoader from "./10-search-loader";
import BooksTab from "./18-books-tab";
import ThemeToggle from "../layout/03-theme-toggle";
import NarrativeResponse, { FIRST_VIEW, type AnswerView } from "../results/01-narrative-response";
import IncompleteSearchWarning from "../results/02-incomplete-search-warning";
import DigDeeperPage, { type DigSource } from "../results/03-cinematic-dig-deeper";
import SearchFailure from "../results/05-search-failure";
import { prepareAnswer, useAnswerStream } from "@/app/hooks/02-use-answer-stream";
import { answerSearchParams, buildSearchHref } from "@/app/lib/22-search-navigation";
import { advancedSearchParams } from "@/app/lib/33-advanced-address";
import type { SearchResults } from "@/app/lib/types/01-search";

const DIG_HASH = "#dig-deeper";

function SearchIcon({ color = "currentColor", size = 18 }: { color?: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

export default function SearchExperience({ q }: { q: string }) {
  const router = useRouter();
  const { phase, failureKind, stage, answer: results, retry } =
    useAnswerStream<SearchResults>(answerSearchParams(q));
  // The ācāryas' passages are searched beside his, so that Advanced opens at once.
  useEffect(() => { prepareAnswer(advancedSearchParams(q)); }, [q]);
  const [followUp, setFollowUp] = useState("");
  const [digOpen, setDigOpen] = useState(false);
  const [digSource, setDigSource] = useState<DigSource | null>(null);
  const [view, setView] = useState<AnswerView>(FIRST_VIEW);
  const answerScrollRef = useRef(0);
  const pushedDigRef = useRef(false);

  const onSearch = useCallback(
    (next: string) => {
      const trimmed = next.trim();
      if (!trimmed) return;
      router.push(buildSearchHref(trimmed));
    },
    [router],
  );

  // Dig Deeper lives at #dig-deeper so Back (or a swipe) returns to the answer.
  useEffect(() => {
    const sync = () => {
      const open = window.location.hash === DIG_HASH;
      if (!open) pushedDigRef.current = false;
      setDigOpen(open);
      if (!open) {
        const y = answerScrollRef.current;
        requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior }));
      }
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  const openDigDeeper = useCallback((source?: DigSource) => {
    answerScrollRef.current = window.scrollY;
    setDigSource(source ?? null);
    if (window.location.hash !== DIG_HASH) {
      window.history.pushState(window.history.state, "", `${window.location.pathname}${window.location.search}${DIG_HASH}`);
      pushedDigRef.current = true;
    }
    setDigOpen(true);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const closeDigDeeper = useCallback(() => {
    if (window.location.hash === DIG_HASH && pushedDigRef.current) {
      // We added this history entry, so stepping back returns to the answer.
      pushedDigRef.current = false;
      window.history.back();
      return;
    }
    if (window.location.hash === DIG_HASH) {
      // Arrived straight on #dig-deeper (a reload): drop the hash in place.
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    }
    setDigOpen(false);
    const y = answerScrollRef.current;
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior }));
  }, []);

  // A new search starts at the top; an answer waits for its reader there.
  useEffect(() => {
    if (phase === "loading") window.scrollTo({ top: 0 });
  }, [phase, q]);

  const showAnswer = (phase === "ready" || phase === "completing") && !!results;

  const submitFollowUp = (e: FormEvent) => {
    e.preventDefault();
    onSearch(followUp);
  };

  if (showAnswer && results && digOpen) {
    return (
      <DigDeeperPage
        key={`${results.query}:${digSource ?? "all"}`}
        q={results.query || q}
        list={results.additional || []}
        totalCount={results.additionalCount}
        truncated={results.additionalTruncated}
        initialSource={digSource}
        onBack={closeDigDeeper}
      />
    );
  }

  const headerRight = (
    <>
      <form className="asp-hsearch" role="search" aria-label="Ask another question" onSubmit={submitFollowUp}>
        <SearchIcon color="rgba(255,248,232,0.75)" />
        <label htmlFor="asp-q-answer" className="asp-sr">Ask another question</label>
        <input
          id="asp-q-answer"
          type="search"
          value={followUp}
          onChange={(e) => setFollowUp(e.target.value)}
          placeholder="Ask another question"
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>
      <Link className="asp-hicon" href="/?entrance=0" aria-label="Ask another question">
        <SearchIcon />
      </Link>
      <ThemeToggle variant="scene" />
    </>
  );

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
            <SearchFailure q={q} kind={failureKind} onRetry={retry} />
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

            <SiteHeader right={headerRight} />

            <div className="asp-answer-head asp-sec">
              {/* The devotee's own question. There is no AI title. */}
              <p className="asp-eyebrow asp-rise">You asked</p>
              <h1 className="asp-answer-q asp-rise" style={{ animationDelay: "100ms" }}>{results.query || q}</h1>

              <BooksTab showing="prabhupada" q={results.query || q} passages={results.passages?.length} />

              {/* A partial answer must announce itself before any teaching text. */}
              <div className="asp-answer-warning">
                <IncompleteSearchWarning
                  sources={results.degradedSources ?? []}
                  degraded={results.degraded}
                  rankingUnavailable={results.rankingUnavailable ?? false}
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
            onOpenDigDeeper={openDigDeeper}
          />

          <SiteFooter />
        </>
      )}
    </div>
  );
}
