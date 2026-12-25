/**
 * 20-advanced-page.tsx — Advanced: the same question in the ācāryas' own books
 *
 * Opened by the button "Advanced" in the wide tab of the answer. Asks
 * /api/search?shelf=acharyas, never mixes with the main answer, and names the
 * writer and the translator of every passage. The answer page has already asked
 * for them (prepareAnswer), so they stand here at once; only a link opened from
 * outside shows the Searching screen. The question and the filters stand
 * in the address, so a reload or a shared link shows the same page; the Back
 * button returns to Śrīla Prabhupāda's answer.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "./11-site-header";
import SiteFooter from "./12-site-footer";
import SearchLoader from "./10-search-loader";
import BooksTab, { PictureCredits } from "./18-books-tab";
import AdvancedFilterBar from "./21-advanced-filters";
import ThemeToggle from "../layout/03-theme-toggle";
import AcharyaCard from "../results/06-acharya-card";
import IncompleteSearchWarning from "../results/02-incomplete-search-warning";
import SearchFailure from "../results/05-search-failure";
import { prepareAnswer, useAnswerStream } from "@/app/hooks/02-use-answer-stream";
import { answerSearchParams, buildSearchHref } from "@/app/lib/22-search-navigation";
import { advancedSearchParams, buildAdvancedHref } from "@/app/lib/33-advanced-address";
import { isFiltered } from "@/app/lib/34-advanced-filters";
import type { AdvancedResults, FilterChoice } from "@/app/lib/types/02-advanced";

/** Cards shown at once; the rest follow on a press. */
const CARDS_AT_ONCE = 20;

export default function AdvancedPage({ q, initialChoice }: { q: string; initialChoice: FilterChoice }) {
  const [choice, setChoice] = useState(initialChoice);
  const [cards, setCards] = useState(CARDS_AT_ONCE);
  const { phase, failureKind, stage, answer, coming, retry } =
    useAnswerStream<AdvancedResults>(advancedSearchParams(q, choice), true);

  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  // Whoever starts here finds Śrīla Prabhupāda's answer ready too.
  useEffect(() => { prepareAnswer(answerSearchParams(q)); }, [q]);

  const choose = (next: FilterChoice) => {
    setChoice(next);
    setCards(CARDS_AT_ONCE);
    window.history.replaceState(window.history.state, "", buildAdvancedHref(q, next));
  };

  const searching = phase === "loading";
  const found = answer?.passages.length ?? 0;
  const answerHref = buildSearchHref(q);

  if (!answer && !coming && phase !== "error") {
    return (
      <div className="asp-page">
        <SearchLoader q={q} stage={stage} done={false} />
      </div>
    );
  }

  return (
    <div className="asp-page asp-adv-page">
      <section className="asp-dark asp-adv-top" aria-label="Your question">
        <div aria-hidden="true" className="asp-adv-glow-a asp-drift" />
        <div aria-hidden="true" className="asp-adv-glow-b asp-drift" />
        <div aria-hidden="true" className="asp-grain asp-grain-10" />
        <SiteHeader
          right={
            <>
              <Link className="asp-adv-back" href={answerHref} aria-label="Śrīla Prabhupāda's answer">
                <span aria-hidden="true">←<span className="asp-not-phone"> Śrīla Prabhupāda&apos;s answer</span></span>
              </Link>
              <ThemeToggle variant="scene" />
            </>
          }
        />
        <div className="asp-answer-head asp-sec">
          <p className="asp-eyebrow asp-rise">You asked</p>
          <h1 className="asp-answer-q asp-rise" style={{ animationDelay: "100ms" }}>{q}</h1>
          <BooksTab showing="acharyas" q={q} volumes={answer?.filters.volumes} />
        </div>
        <div aria-hidden="true" className="asp-adv-fade" />
      </section>

      <main className="asp-adv-main asp-sec">
        <div className="asp-adv-col">
          {answer && (
            <AdvancedFilterBar
              filters={answer.filters}
              choice={choice}
              onChoose={choose}
              status={searching ? "Searching…" : phase === "error" ? "" : `${found} ${found === 1 ? "passage" : "passages"}`}
            />
          )}

          {!answer && coming && <p className="asp-adv-coming" role="status">The passages are coming…</p>}

          <aside className="asp-adv-about" aria-label="About these passages">
            <p className="asp-not-phone">
              These are the ācāryas&apos; own books in English translation, not Śrīla Prabhupāda&apos;s words. Every passage names its translator. Read each one in full before you rely on it.
            </p>
            <p className="asp-only-phone">
              The ācāryas&apos; own books in translation, not Śrīla Prabhupāda&apos;s words. Every passage names its translator.
            </p>
          </aside>

          {phase === "error" ? (
            <SearchFailure q={q} kind={failureKind} onRetry={retry} />
          ) : answer && (
            <div className="asp-adv-list" aria-busy={searching}>
              <IncompleteSearchWarning
                sources={answer.degradedSources}
                degraded={answer.degraded}
                rankingUnavailable={answer.rankingUnavailable}
              />
              {answer.passages.slice(0, cards).map((p, i) => (
                <AcharyaCard key={`${answer.requestId}:${p.id}`} p={p} index={i} queryTerms={answer.queryTerms} />
              ))}
              {found === 0 && (
                <p className="asp-adv-empty">
                  {isFiltered(choice)
                    ? "No passage fits these filters. Take one filter away."
                    : "No passages found for that phrasing. Try other words, or a different spelling."}
                </p>
              )}
              {found > cards && (
                <button type="button" className="asp-btn-ghost asp-adv-more" onClick={() => setCards((n) => n + CARDS_AT_ONCE)}>
                  Show {Math.min(CARDS_AT_ONCE, found - cards)} more
                </button>
              )}
            </div>
          )}

          <div className="asp-adv-end">
            <p>These passages come from translations. Read each one in full in the book, and ask senior devotees when something is unclear. We cannot take responsibility for how a passage is understood.</p>
            <div className="asp-panel-actions">
              <Link className="asp-btn-primary" href={answerHref}>Back to Śrīla Prabhupāda&apos;s answer</Link>
              <Link className="asp-btn-ghost" href="/?entrance=0">Ask another question</Link>
            </div>
            <PictureCredits all />
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
