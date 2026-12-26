/**
 * 20-advanced-page.tsx — Advanced: the same question in the ācāryas' own books
 *
 * Opened by the ācāryas' faces above the answer. Asks
 * /api/search?shelf=acharyas, never mixes with the main answer, and names the
 * writer and the translator of every passage. One request brought them together
 * with Śrīla Prabhupāda's answer, so they stand here at once. The Searching
 * screen never shows here (the owner, 25 December 2026): whoever is quicker than
 * the search sees this page and one quiet line. The question and the filters stand
 * in the address, so a reload or a shared link shows the same page; the Back
 * button returns to Śrīla Prabhupāda's answer. The best twenty passages stand
 * here; all of them, and his, are in Dig Deeper, a window over this page that needs
 * no search of its own. A message
 * with several questions shows their list first, as on Śrīla Prabhupāda's side; the
 * filters belong to the question that is open.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "./11-site-header";
import SiteFooter from "./12-site-footer";
import BooksTab, { PictureCredits } from "./18-books-tab";
import AdvancedFilterBar from "./21-advanced-filters";
import HeaderSearch from "./29-header-search";
import AcharyaCard from "../results/06-acharya-card";
import DigDeeper, { DigDeeperCard, theirWays } from "../results/03-dig-deeper";
import IncompleteSearchWarning from "../results/02-incomplete-search-warning";
import SearchFailure from "../results/05-search-failure";
import SearchReportLine from "../results/07-search-report";
import BeforeYouFollow, { YourGuru } from "../results/12-before-you-follow";
import { BackToQuestions, OpenQuestionHead, QuestionList } from "../results/11-question-list";
import { useAnswerStream } from "@/app/hooks/02-use-answer-stream";
import { useDigDeeper } from "@/app/hooks/05-use-dig-deeper";
import { useOpenQuestion } from "@/app/hooks/06-use-open-question";
import { shelfState, useOtherSide } from "@/app/hooks/07-use-other-side";
import { answerSearchParams, buildSearchHref, type QuestionPlace } from "@/app/lib/22-search-navigation";
import { advancedSearchParams, buildAdvancedHref, readFilterChoice } from "@/app/lib/33-advanced-address";
import { isFiltered } from "@/app/lib/34-advanced-filters";
import { ask } from "@/app/lib/38-answer-store";
import { ON_THE_PAGE } from "@/app/lib/50-one-shelf";
import { holdsSeveral, type SearchResults, type SeveralAnswers } from "@/app/lib/types/01-search";
import { NO_CHOICE, type AdvancedResults, type FilterChoice } from "@/app/lib/types/02-advanced";

type Answer = AdvancedResults | SeveralAnswers<AdvancedResults>;

/** `one`: the visitor wants the message answered as one question. */
export default function AdvancedPage({ q, one, initialChoice }: { q: string; one: boolean; initialChoice: FilterChoice }) {
  const question = useOpenQuestion();
  const choice = readFilterChoice(new URLSearchParams(useSearchParams()));
  // Whoever arrives at one question of a message brings its filters, not those of the message.
  const [params] = useState(() => advancedSearchParams(q, question.part ? NO_CHOICE : initialChoice, { one }));
  const whole = useAnswerStream<Answer>(params);
  const list = whole.answer && holdsSeveral(whole.answer) ? whole.answer : null;
  const open = list?.several[question.part - 1];
  const waiting = question.part > 0 && whole.phase !== "ready";
  const dig = useDigDeeper("acharyas");
  const own = useAnswerStream<Answer>(
    open ? advancedSearchParams(open.question, choice, { one: true })
      : list || waiting ? params
      : advancedSearchParams(q, choice, { one }),
    true,
  );
  const { phase, failureKind, answer: found, searchingAgain, again } = own;
  const answer = found && !holdsSeveral(found) ? found : null;
  const his = useOtherSide<SearchResults>(answerSearchParams(q, { one }), open?.question, dig.side === "all" || dig.side === "prabhupada");
  const asked = open?.words ?? q;
  const place: QuestionPlace = open ? { part: question.part } : { one };

  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  // Whoever starts here, on a link with filters, finds Śrīla Prabhupāda's answer ready too.
  useEffect(() => { ask(answerSearchParams(q, { one }), { alone: true }); }, [q, one]);

  const choose = (next: FilterChoice) =>
    window.history.replaceState(null, "", buildAdvancedHref(q, next, place));

  const searching = phase === "loading" || searchingAgain;
  const count = answer?.passages.length ?? 0;
  const showList = list && !open;

  return (
    <div className="asp-page asp-adv-page">
      <section className="asp-dark asp-adv-top" aria-label="Your question">
        <div aria-hidden="true" className="asp-adv-glow-a asp-drift" />
        <div aria-hidden="true" className="asp-adv-glow-b asp-drift" />
        <div aria-hidden="true" className="asp-grain asp-grain-10" />
        <SiteHeader right={<HeaderSearch id="asp-q-advanced" />} />
        <div key={open ? question.part : 0} className="asp-answer-head asp-sec">
          {open && list ? (
            <OpenQuestionHead question={open} part={question.part} total={list.several.length} onClose={question.close} />
          ) : (
            <>
              <p className="asp-eyebrow asp-rise">You asked</p>
              <h1 className={`asp-answer-q asp-rise${list ? " asp-qs-message" : ""}`} style={{ animationDelay: "100ms" }}>{q}</h1>
            </>
          )}
          <BooksTab showing="acharyas" q={q} place={place} />
        </div>
        <div aria-hidden="true" className="asp-adv-fade" />
      </section>

      <main className="asp-adv-main asp-sec">
        <div className="asp-adv-col">
          {showList && (
            <QuestionList
              answers={list}
              params={params}
              count={({ passages }) => Math.min(passages.length, ON_THE_PAGE)}
              onOpen={question.show}
              oneHref={buildAdvancedHref(q, undefined, { one: true })}
            />
          )}

          {answer && (
            <AdvancedFilterBar
              filters={answer.filters}
              choice={choice}
              onChoose={choose}
              status={searching ? "Searching…" : phase === "error" ? "" : `${count} ${count === 1 ? "passage" : "passages"}`}
            />
          )}

          {!answer && !showList && phase !== "error" && <p className="asp-adv-coming" role="status">The passages are coming…</p>}

          {phase === "error" ? (
            <SearchFailure q={asked} kind={failureKind} onRetry={again} />
          ) : answer && (
            <div className="asp-adv-list" aria-busy={searching}>
              <IncompleteSearchWarning
                sources={answer.degradedSources}
                degraded={answer.degraded && count === 0}
                rankingUnavailable={answer.rankingUnavailable}
                onAgain={again}
                searching={searchingAgain}
              />
              {answer.passages.slice(0, ON_THE_PAGE).map((p, i) => (
                <AcharyaCard key={`${answer.requestId}:${p.id}`} p={p} index={i} queryTerms={answer.queryTerms} />
              ))}
              {count === 0 && (
                <p className="asp-adv-empty">
                  {isFiltered(choice)
                    ? "No passage fits these filters. Take one filter away."
                    : "No passages found for that phrasing. Try other words, or a different spelling."}
                </p>
              )}
              {open && list && (
                <div className="asp-qs-after"><BackToQuestions total={list.several.length} onClose={question.close} /></div>
              )}
              <DigDeeperCard side="acharyas" his={his.answer?.totalResults ?? 0} theirs={count} here={Math.min(count, ON_THE_PAGE)} ways={theirWays(answer)} onOpen={dig.show} />
            </div>
          )}

          <div className="asp-adv-end">
            <BeforeYouFollow side="acharyas">
              These passages come from translations. We cannot take responsibility for how a passage is understood. Read each one in full in the book, and speak with your <YourGuru /> before you follow it.
            </BeforeYouFollow>
            <div className="asp-panel-actions">
              <Link className="asp-btn-primary" href={buildSearchHref(q, place)}>Back to Śrīla Prabhupāda&apos;s answer</Link>
              <Link className="asp-btn-ghost" href="/?entrance=0">Ask another question</Link>
            </div>
            <PictureCredits />
            <SearchReportLine report={answer?.report} question={asked} requestId={answer?.requestId} />
          </div>
        </div>
      </main>
      <SiteFooter />

      {answer && dig.side && (
        <DigDeeper q={asked} side={dig.side} onSide={dig.turn} choice={dig.choice} his={his} theirs={shelfState(own, answer)}
          narrowed={isFiltered(choice)} onClose={dig.close} />
      )}
    </div>
  );
}
