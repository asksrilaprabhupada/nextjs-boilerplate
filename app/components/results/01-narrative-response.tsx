/**
 * 01-narrative-response.tsx — The answer, printed from one list (cinematic redesign)
 *
 * Designs: docs/redesign/designs/Answer.dc.html and PhoneAnswer.dc.html.
 *
 * The server sends `results.passages`: every passage the reranker judged
 * relevant, words included, in the reranker's order. This component walks that
 * list from first to last and prints each passage as a card (13-passage-card.tsx).
 * There is no look-up table, no id-joining, and nothing written by a model: no
 * title, no summary, no context.
 *
 * Around the passages: the short "read in full" note, whose "Why this matters"
 * opens a window (12-before-you-follow.tsx), and the choice All, Books, Talks,
 * Letters at the top; the Dig Deeper card, which opens the window with every
 * passage of this search (03-dig-deeper.tsx); the way to the previous ācāryas'
 * books; and
 * the full disclaimer beside the photograph of Śrīla Prabhupāda at his desk.
 *
 * "All" opens with the best few passages, and one button shows the rest: seven
 * on a computer, five on a phone (app/advanced.css). Nothing is left out of the
 * page: what is folded away is said in the button, and a passage keeps its place
 * in the order of the whole answer whatever is chosen.
 *
 * The owner's private page /review prints a stored answer with this same
 * component, so the owner sees what the visitor saw. There, and only there,
 * `under` puts something below each passage.
 */
"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import SearchReportLine from "./07-search-report";
import { ACHARYA_VOLUMES, PictureCredits } from "../cinematic/18-books-tab";
import { DigDeeperCard, hisWays } from "./03-dig-deeper";
import BeforeYouFollow, { YourGuru } from "./12-before-you-follow";
import PassageCard from "./13-passage-card";
import { countSources, sourceOf, type DigSource } from "@/app/lib/31-dig-deeper";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";
import type { DigStart } from "@/app/lib/50-one-shelf";
import type { SearchResults } from "@/app/lib/types/01-search";

function BookIcon({ size = 20 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#8a5a0b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 21V5" />
      <path d="M9 7h6" />
    </svg>
  );
}

/** What of the answer is on the screen. Kept by the page, so Dig Deeper and back changes nothing. */
export interface AnswerView {
  /** Only one kind of source, or everything. */
  source: DigSource | null;
  /** "All" shows every passage, not only the best few. */
  whole: boolean;
}
export const FIRST_VIEW: AnswerView = { source: null, whole: false };

/** How many passages "All" opens with. app/advanced.css hides the rest by the same numbers. */
export const OPENING = { computer: 7, phone: 5 } as const;

const SOURCE_TABS: readonly { source: DigSource | null; name: string }[] = [
  { source: null, name: "All" },
  { source: "scripture", name: "Books" },
  { source: "lecture", name: "Talks" },
  { source: "letter", name: "Letters" },
];

interface Props {
  results: SearchResults;
  /** The visitor's own words. One of several questions was searched in a completed form (`results.query`), which is never shown. */
  asked?: string;
  /** The same question in the ācāryas' books. */
  advancedHref?: string;
  /** What stands below the passages: the way back to the list of questions. */
  after?: ReactNode;
  view: AnswerView;
  onView: (view: AnswerView) => void;
  onSearch: (q: string) => void;
  /** How many passages of the ācāryas the same search found; 0 while they are not here. */
  theirs?: number;
  /** Opens the Dig Deeper window. */
  onOpenDigDeeper: (start: DigStart) => void;
  /** Only on /review: what stands below a passage, by its place in the answer. */
  under?: (index: number) => ReactNode;
}

/** "Show the other 13 passages", for one width of the screen. */
function OtherPassages({ total, shown, className }: { total: number; shown: number; className: string }) {
  const others = total - shown;
  return <span className={className}>Show the other {others === 1 ? "passage" : `${others} passages`}</span>;
}

export default function NarrativeResponse({
  results, asked = results.query, advancedHref = buildAdvancedHref(asked), after, view, onView, onSearch, theirs = 0, onOpenDigDeeper, under,
}: Props) {
  const passages = results.passages || [];
  const queryTerms = results.queryTerms || [];
  const listRef = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState(false);

  const counts = countSources(passages);
  const tabs = SOURCE_TABS.filter((tab) => tab.source === null || counts[tab.source] > 0);
  const folded = view.source === null && !view.whole && passages.length > OPENING.phone;

  const choose = (next: AnswerView) => {
    setTouched(true);
    onView(next);
  };
  const showWhole = () => {
    // The reader goes on where the list ended: the first passage that was folded away.
    const next = [...(listRef.current?.children ?? [])]
      .find((el): el is HTMLElement => el instanceof HTMLElement && el.offsetParent === null);
    choose({ source: null, whole: true });
    requestAnimationFrame(() => next?.focus({ preventScroll: true }));
  };

  return (
    <main className="asp-answer-main asp-sec">
      <div className="asp-answer-col">
        <aside aria-label="Read in full" className="asp-disc-short">
          <BookIcon />
          <BeforeYouFollow side="prabhupada">
            These are passages, not the whole teaching. Read each one in full, and speak with your <YourGuru /> before you follow it.
          </BeforeYouFollow>
        </aside>

        {results.totalResults === 0 ? (
          <div className="asp-panel" style={{ marginTop: 40 }}>
            <p className="asp-panel-title">
              {results.retrievalStatus === "degraded"
                ? "No passages were found in the sources that were available."
                : "No passages found for that phrasing."}
            </p>
            <p className="asp-panel-text">
              Try rephrasing your question — or a different spelling (Krsna, Krishna, and Kṛṣṇa all work).
            </p>
            <div className="asp-panel-actions">
              {["What is the soul?", "How to chant with attention", "Overcoming anger"].map((q) => (
                <button key={q} type="button" className="asp-btn-ghost" onClick={() => onSearch(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="asp-pick">
              {tabs.length > 2 && (
                <div role="group" aria-label="Show passages from" className="asp-pick-tabs">
                  {tabs.map((tab) => (
                    <button
                      key={tab.name}
                      type="button"
                      aria-pressed={view.source === tab.source}
                      onClick={() => choose({ ...view, source: tab.source })}
                    >
                      {tab.name} <span>{tab.source === null ? passages.length : counts[tab.source]}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="asp-pick-key"><span aria-hidden="true" />The line closest to your question</p>
            </div>

            <div ref={listRef} className="asp-passages" data-folded={folded || undefined} data-touched={touched || undefined}>
              {passages.map((p, i) => (
                <PassageCard
                  key={`${results.query}:${p.type}:${p.reference ?? p.label}:${i}`}
                  p={p}
                  index={i}
                  queryTerms={queryTerms}
                  hidden={view.source !== null && sourceOf(p.type) !== view.source}
                  under={under?.(i)}
                />
              ))}
            </div>

            {folded && (
              <div className={`asp-others${passages.length > OPENING.computer ? "" : " asp-only-phone"}`}>
                <button type="button" className="asp-btn-ghost" onClick={showWhole}>
                  {passages.length > OPENING.computer && (
                    <OtherPassages className="asp-not-phone" total={passages.length} shown={OPENING.computer} />
                  )}
                  <OtherPassages className="asp-only-phone" total={passages.length} shown={OPENING.phone} />
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              </div>
            )}

            {after && <div className="asp-qs-after">{after}</div>}

            <DigDeeperCard side="prabhupada" his={results.totalResults} theirs={theirs} here={passages.length} ways={hisWays(results)} onOpen={onOpenDigDeeper} />

            <section className="asp-advcard" aria-labelledby="asp-adv-h">
              <div className="asp-advcard-in">
                <p className="asp-advcard-kicker">Advanced</p>
                <h2 id="asp-adv-h">What did the <em>previous ācāryas</em> say?</h2>
                <p className="asp-advcard-sub">
                  {`The same question, searched in ${ACHARYA_VOLUMES} books of the previous ācāryas in English translation. It opens on its own page, apart from Śrīla Prabhupāda's words.`}
                </p>
                <Link className="asp-advcard-link" href={advancedHref} prefetch>
                  Open Advanced
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
              </div>
            </section>
          </>
        )}

        <section id="asp-read-full" aria-labelledby="asp-disc-h" className="asp-disc-full">
          <figure className="asp-disc-fig">
            <div className="asp-disc-frame">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/redesign/photos/translating.webp"
                alt="Śrīla Prabhupāda at his desk, working on his books"
                width={526}
                height={520}
                loading="lazy"
                decoding="async"
              />
            </div>
          </figure>
          <p className="asp-kicker">Before you rely on a passage</p>
          <h2 id="asp-disc-h">
            Read his words <em className="asp-grad-em">in full.</em>
          </h2>
          <p className="asp-disc-text">
            This site finds Śrīla Prabhupāda&apos;s words and shows exactly where they come from. It does not give the whole teaching. Read every passage in its full context, on Vedabase or in the original book, and ask senior devotees when something is unclear. We cannot take responsibility for how a passage is understood.
          </p>
          <BeforeYouFollow side="prabhupada" className="asp-disc-text">
            This site only gives you direction. Before you put something into practice, discuss it with your <YourGuru />.
          </BeforeYouFollow>
          <p className="asp-disc-tag">Nothing added. Nothing invented.</p>
          <Link className="asp-btn-ghost" href="/?entrance=0">Ask another question</Link>
        </section>
        <PictureCredits />
        <SearchReportLine report={results.report} question={asked} requestId={results.requestId} />
      </div>
    </main>
  );
}
