/**
 * 09-search-experience.tsx — Live Search Experience (client orchestrator)
 *
 * The destination of the home page's search. Opens the /api/search SSE stream
 * for the question in `q`, drives the Searching screen from real pipeline stage
 * events, then shows the Answer (cinematic redesign: dark band with "You
 * asked" and the devotee's own question, the two faces that lead to the ācāryas,
 * then the passages from components/results/01-narrative-response). Dig Deeper
 * opens as its own screen from the answer's card (05-use-dig-deeper). A message
 * with several questions shows their list first, and one answer at a time
 * (11-question-list, 06-use-open-question). How a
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
import BooksTab, { PictureCredits } from "./18-books-tab";
import HeaderSearch from "./29-header-search";
import NarrativeResponse, { FIRST_VIEW, type AnswerView } from "../results/01-narrative-response";
import IncompleteSearchWarning from "../results/02-incomplete-search-warning";
import HisDigDeeper from "../results/03-cinematic-dig-deeper";
import SearchFailure from "../results/05-search-failure";
import { BackToQuestions, OpenQuestionHead, QuestionList } from "../results/11-question-list";
import { useAnswerStream } from "@/app/hooks/02-use-answer-stream";
import { useDigDeeper } from "@/app/hooks/05-use-dig-deeper";
import { useOpenQuestion } from "@/app/hooks/06-use-open-question";
import { answerSearchParams, buildSearchHref, type QuestionPlace } from "@/app/lib/22-search-navigation";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";
import { askQuestion, partParams } from "@/app/lib/38-answer-store";
import { holdsSeveral, type SearchResults, type SeveralAnswers } from "@/app/lib/types/01-search";

type Answer = SearchResults | SeveralAnswers<SearchResults>;

/** `one`: the visitor wants the message answered as one question. */
export default function SearchExperience({ q, one }: { q: string; one: boolean }) {
  const router = useRouter();
  // One request brings his answer and the ācāryas' passages, so Advanced opens at once.
  const params = answerSearchParams(q, { one });
  const whole = useAnswerStream<Answer>(params).answer;
  const list = whole && holdsSeveral(whole) ? whole : null;
  const question = useOpenQuestion();
  const open = list?.several[question.part - 1];
  // The answer of the open question came with the whole message and is known under its own name.
  const { phase, failureKind, stage, answer, searchingAgain, again } =
    useAnswerStream<Answer>(open ? partParams(params, open.question) : params);
  const results = answer && !holdsSeveral(answer) ? answer : null;
  const asked = open?.words ?? q;
  const place: QuestionPlace = open ? { part: question.part } : { one };
  const dig = useDigDeeper();
  const [views, setViews] = useState<Record<string, AnswerView>>({});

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

  const showAnswer = (phase === "ready" || phase === "completing") && !!answer;
  const head = open && list ? (
    <OpenQuestionHead question={open} part={question.part} total={list.several.length} onClose={question.close} />
  ) : (
    <>
      {/* The devotee's own question. There is no AI title. */}
      <p className="asp-eyebrow asp-rise">You asked</p>
      <h1 className={`asp-answer-q asp-rise${list ? " asp-qs-message" : ""}`} style={{ animationDelay: "100ms" }}>{q}</h1>
    </>
  );

  if (showAnswer && results && dig.open) {
    return <HisDigDeeper key={results.query} q={asked} results={results} initialChoice={dig.choice} onBack={dig.close} />;
  }

  return (
    <div className="asp-page search-experience">
      {(phase === "loading" || phase === "completing") && (
        <SearchLoader q={asked} stage={stage} done={phase === "completing"} />
      )}

      {phase === "error" && (
        <>
          <section className="asp-dark" aria-label="Your question">
            <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
            <SiteHeader />
            <div className="asp-answer-head asp-sec">
              {head}
            </div>
            <div aria-hidden="true" className="asp-answer-fade" />
          </section>
          <main className="asp-answer-main asp-sec">
            <SearchFailure q={asked} kind={failureKind} onRetry={again} />
          </main>
          <SiteFooter />
        </>
      )}

      {showAnswer && (
        <>
          <section className="asp-dark" aria-label="Your question">
            <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
            <div aria-hidden="true" className="asp-answer-glow-gold asp-drift" />
            <div aria-hidden="true" className="asp-answer-glow-violet asp-drift" />
            <div aria-hidden="true" className="asp-answer-glow-phone" />
            <div aria-hidden="true" className="asp-grain asp-grain-10" />

            <SiteHeader right={<HeaderSearch id="asp-q-answer" />} />

            {/* Another question is another band: its title comes in like that of any answer. */}
            <div key={question.part} className="asp-answer-head asp-sec">
              {head}

              <BooksTab showing="prabhupada" q={q} place={place} />

              {/* A partial answer must announce itself before any teaching text. */}
              {results && (
                <div className="asp-answer-warning">
                  <IncompleteSearchWarning
                    sources={results.degradedSources ?? []}
                    degraded={results.degraded && results.passages.length === 0}
                    rankingUnavailable={results.rankingUnavailable ?? false}
                    onAgain={again}
                    searching={searchingAgain}
                  />
                </div>
              )}
            </div>
            <div aria-hidden="true" className="asp-answer-fade" />
          </section>

          {results ? (
            <NarrativeResponse
              key={question.part}
              results={results}
              asked={asked}
              advancedHref={buildAdvancedHref(q, undefined, place)}
              after={open && list && <BackToQuestions total={list.several.length} onClose={question.close} />}
              view={views[asked] ?? FIRST_VIEW}
              onView={(view) => setViews((all) => ({ ...all, [asked]: view }))}
              onSearch={onSearch}
              onOpenDigDeeper={dig.show}
            />
          ) : list && (
            <main className="asp-answer-main asp-sec">
              <div className="asp-answer-col">
                <QuestionList
                  answers={list}
                  params={params}
                  count={(found) => found.passages.length}
                  onOpen={question.show}
                  oneHref={buildSearchHref(q, { one: true })}
                />
                <PictureCredits />
              </div>
            </main>
          )}

          <SiteFooter />
        </>
      )}
    </div>
  );
}
