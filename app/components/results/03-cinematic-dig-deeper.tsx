/**
 * 03-cinematic-dig-deeper.tsx — Dig Deeper, for both sides
 *
 * Every other passage THIS SEARCH found — not everything the library holds —
 * with filters that go into detail (the owner, 25 December 2026: "Well detailed
 * filter system in both Srila Prabhupada and Previous acharyas in the dig
 * deeper"). Śrīla Prabhupāda's: kind, book → canto → chapter, what a lecture is
 * on, year, place, receiver of a letter. The ācāryas': ācārya, scripture → canto
 * → chapter, book, kind, translator. A filter without a choice is not shown.
 *
 * The passages are here already, so a filter asks no server and there is nothing
 * to wait for. What the page before shows is not repeated in the list, but the
 * line above it says how many of those fit the filters too.
 *
 * "Best match" keeps the order of the answer; "Book order" sorts by place.
 *
 * Here: the card at the end of an answer, the screen itself, and Śrīla
 * Prabhupāda's side of it. The ācāryas' side is 10-acharya-dig-deeper.tsx.
 */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import SiteHeader from "../cinematic/11-site-header";
import SiteFooter from "../cinematic/12-site-footer";
import CitationBar from "./04-citation-bar";
import BeforeYouFollow, { YourGuru } from "./12-before-you-follow";
import { ShelfFilters, ShelfFiltersWindow } from "./09-shelf-filters";
import { countSources, HIS_FACETS, inBookOrder, SOURCE_NAME, type DigOrder, type DigSource } from "@/app/lib/31-dig-deeper";
import {
  chosenOf, fitsShelf, isChosen, NO_SHELF_CHOICE, press, usefulFacets,
  type Facet, type ShelfChoice,
} from "@/app/lib/48-shelf-filters";
import type { AdditionalSearchPassage, SearchResults } from "@/app/lib/types/01-search";

const many = (n: number): string => `${n.toLocaleString("en-US")} ${n === 1 ? "passage" : "passages"}`;

/* ── the card at the end of an answer ───────────────────────────────────── */

/** A way straight to one part of the shelf. */
export interface DigWay { name: string; choice: ShelfChoice }

export function DigDeeperCard({ total, sub, ways, onOpen }: {
  total: number;
  sub: string;
  ways: readonly DigWay[];
  onOpen: (choice?: ShelfChoice) => void;
}) {
  if (total === 0) return null;
  return (
    <section aria-labelledby="asp-dig-h" className="asp-digcard">
      <p className="asp-kicker">Dig deeper</p>
      <h2 id="asp-dig-h">
        {total.toLocaleString("en-US")} more {total === 1 ? "passage" : "passages"}{" "}
        <em className="asp-grad-em">retrieved in this search</em>
      </h2>
      <p className="asp-digcard-sub">{sub}</p>
      <div className="asp-digcard-actions">
        <button type="button" className="asp-btn-primary" onClick={() => onOpen()}>Open Dig Deeper</button>
        {ways.map(({ name, choice }) => (
          <button key={name} type="button" className="asp-btn-ghost" onClick={() => onOpen(choice)}>{name}</button>
        ))}
      </div>
    </section>
  );
}

const SOURCES: readonly DigSource[] = ["scripture", "lecture", "letter"];

/** Under Śrīla Prabhupāda's answer. */
export function HisDigDeeperCard({ results, onOpen }: { results: SearchResults; onOpen: (choice?: ShelfChoice) => void }) {
  const list = results.additional ?? [];
  const counts = countSources(list);
  return (
    <DigDeeperCard
      total={list.length === 0 ? 0 : Math.max(list.length, results.additionalCount ?? 0)}
      sub="Filter them by book and chapter, kind, year or place, so you can go straight to what you want."
      ways={SOURCES.filter((source) => counts[source] > 0)
        .map((source) => ({ name: SOURCE_NAME[source], choice: { kind: [SOURCE_NAME[source]] } }))}
      onOpen={onOpen}
    />
  );
}

/* ── the screen ─────────────────────────────────────────────────────────── */

const PAGE_SIZE = 30;

export interface DigDeeperProps<P> {
  q: string;
  /** Whose words these are: "Śrīla Prabhupāda", "Previous ācāryas". */
  whose: string;
  list: readonly P[];
  /** The passages that the page before shows. */
  inAnswer: readonly P[];
  /** How many there were, when the list had to be shortened. */
  retrieved?: number;
  facets: readonly Facet<P>[];
  bookOrder: (a: P, b: P) => number;
  initialChoice?: ShelfChoice;
  row: (passage: P) => ReactNode;
  /** What stands under the filters. */
  hint: string;
  /** The last line of the page. */
  foot: ReactNode;
  className?: string;
  back: { long: string; short: string };
  onBack: () => void;
}

export function DigDeeperScreen<P>({
  q, whose, list, inAnswer, retrieved = list.length, facets: all, bookOrder, initialChoice = NO_SHELF_CHOICE,
  row, hint, foot, className = "", back, onBack,
}: DigDeeperProps<P>) {
  const [choice, setChoice] = useState<ShelfChoice>(initialChoice);
  const [order, setOrder] = useState<DigOrder>("best");
  const [pages, setPages] = useState(1);
  const [windowOpen, setWindowOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const results = useRef<HTMLDivElement>(null);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  // Whoever changes the list from far down in it sees the new one from its beginning.
  useLayoutEffect(() => {
    const top = results.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 20, behavior: "instant" });
  }, [choice, order]);

  const total = Math.max(list.length, retrieved);
  const facets = useMemo(() => usefulFacets(list, all), [list, all]);
  const fitting = useMemo(() => {
    const fits = list.filter((passage) => fitsShelf(passage, all, choice));
    return order === "book" ? fits.sort(bookOrder) : fits;
  }, [list, all, choice, order, bookOrder]);
  const alsoInAnswer = useMemo(() => inAnswer.filter((passage) => fitsShelf(passage, all, choice)).length, [inAnswer, all, choice]);
  /** Each passage keeps its key whatever is ticked, so an opened one stays open. */
  const keys = useMemo(() => new Map(list.map((passage, i) => [passage, i])), [list]);

  const choose = (next: ShelfChoice) => {
    setChoice(next);
    setPages(1);
  };
  const chosen = chosenOf(all, choice);
  const filtered = isChosen(choice);
  const visible = fitting.slice(0, pages * PAGE_SIZE);
  const panel = { list, facets, choice, onChoice: choose };

  return (
    <div className={`asp-page asp-dig ${className}`.trim()}>
      <section className="asp-dark" aria-label="Dig deeper">
        <div aria-hidden="true" className="asp-layer asp-dig-band-base" />
        <div aria-hidden="true" className="asp-grain" style={{ opacity: 0.1 }} />
        <SiteHeader
          right={
            <button type="button" className="asp-ghost-pill" onClick={onBack} aria-label={back.long}>
              <span aria-hidden="true" className="asp-not-phone">← {back.long}</span>
              <span aria-hidden="true" className="asp-only-phone">← {back.short}</span>
            </button>
          }
        />
        <div className="asp-dig-head asp-sec">
          <p className="asp-eyebrow asp-rise">Dig deeper · {whose}</p>
          <h1 ref={heading} tabIndex={-1} className="asp-dig-h1 asp-rise" style={{ animationDelay: "80ms", outline: "none" }}>
            {total.toLocaleString("en-US")} more {total === 1 ? "passage" : "passages"}{" "}
            <em>retrieved in this search</em>
          </h1>
          <p className="asp-dig-sub asp-rise" style={{ animationDelay: "160ms" }}>For “{q}”</p>
        </div>
      </section>

      <div className="asp-dig-main asp-sec">
        <div className="asp-dig-layout">
          {facets.length > 0 && (
            <nav className="asp-shelf" aria-label="Filter passages">
              <ShelfFilters {...panel} openAtFirst={2} />
              <p className="asp-shelf-hint">{hint}</p>
            </nav>
          )}

          <div ref={results} className="asp-dig-results">
            <div className="asp-dig-tools">
              {facets.length > 0 && (
                <button type="button" className="asp-fb asp-dig-filters" data-lit={filtered || undefined} aria-haspopup="dialog" onClick={() => setWindowOpen(true)}>
                  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M4 6h16M7 12h10M10 18h4" />
                  </svg>
                  {filtered ? `Filters · ${chosen.length}` : "Filters"}
                </button>
              )}
              <div className="asp-order" role="group" aria-label="Order">
                <button type="button" aria-pressed={order === "best"} onClick={() => setOrder("best")}>Best match</button>
                <button type="button" aria-pressed={order === "book"} onClick={() => setOrder("book")}>Book order</button>
              </div>
            </div>

            {filtered && (
              <ul className="asp-chosen" aria-label="Chosen filters">
                {chosen.map(({ facet, key, name }) => (
                  <li key={`${facet}:${key}`}>
                    <button type="button" aria-label={`Take away: ${name}`} onClick={() => choose(press(choice, facet, key))}>
                      <span>{name}</span> <span aria-hidden="true">✕</span>
                    </button>
                  </li>
                ))}
                <li><button type="button" className="asp-chosen-clear" onClick={() => choose(NO_SHELF_CHOICE)}>Clear all</button></li>
              </ul>
            )}

            <div className="asp-dig-group-head">
              <h2>{many(fitting.length)}</h2>
            </div>
            <p className="asp-dig-status" role="status" aria-live="polite">
              {filtered
                ? `${fitting.length.toLocaleString("en-US")} of ${list.length.toLocaleString("en-US")} retrieved in this search.`
                  + (alsoInAnswer > 0 ? ` ${alsoInAnswer} more that ${alsoInAnswer === 1 ? "fits stands" : "fit stand"} on the page before.` : "")
                : order === "book" ? "In the order of the books." : "The best match stands first."}
            </p>

            {fitting.length === 0 ? (
              <div className="asp-panel" style={{ marginTop: 24 }}>
                <p className="asp-panel-title">No passages match this choice</p>
                <p className="asp-panel-text">Take one filter away.</p>
                <div className="asp-panel-actions">
                  <button type="button" className="asp-btn-ghost" onClick={() => choose(NO_SHELF_CHOICE)}>Clear all</button>
                </div>
              </div>
            ) : (
              <ol className="asp-rows">
                {visible.map((passage) => <li key={keys.get(passage)} className="asp-row">{row(passage)}</li>)}
              </ol>
            )}

            {fitting.length > visible.length && (
              <div className="asp-dig-more">
                <button type="button" className="asp-btn-ghost" onClick={() => setPages((n) => n + 1)}>
                  Show {Math.min(PAGE_SIZE, fitting.length - visible.length)} more
                </button>
              </div>
            )}

            {total > list.length && (
              <p className="asp-dig-foot">
                {`${many(total)} were found. The list was shortened to ${list.length.toLocaleString("en-US")} to fit the response.`}
              </p>
            )}
            {foot}
          </div>
        </div>
      </div>
      {windowOpen && <ShelfFiltersWindow {...panel} shown={fitting.length} hint={hint} onClose={() => setWindowOpen(false)} />}
      <SiteFooter />
    </div>
  );
}

/* ── Śrīla Prabhupāda's side ────────────────────────────────────────────── */

function HisRow({ passage }: { passage: AdditionalSearchPassage }) {
  return (
    <>
      {passage.label ? <p className="asp-passage-label">{passage.label}</p> : null}
      {passage.provenanceNote ? <p className="asp-passage-note" style={{ marginTop: 0, marginBottom: 8 }}>{passage.provenanceNote}</p> : null}
      {passage.snippet ? <p className="asp-row-text">{passage.snippet}</p> : null}
      <CitationBar passage={passage} copyText={passage.snippet} />
    </>
  );
}

const NOTHING: readonly never[] = [];

export default function HisDigDeeper({ q, results, initialChoice, onBack }: {
  q: string;
  results: SearchResults;
  initialChoice?: ShelfChoice;
  onBack: () => void;
}) {
  return (
    <DigDeeperScreen<SearchResults["passages"][number] | AdditionalSearchPassage>
      q={q}
      whose="Śrīla Prabhupāda"
      list={results.additional ?? NOTHING}
      inAnswer={results.passages ?? NOTHING}
      retrieved={results.additionalCount}
      facets={HIS_FACETS}
      bookOrder={inBookOrder}
      initialChoice={initialChoice}
      row={(passage) => <HisRow passage={passage as AdditionalSearchPassage} />}
      hint="These filters sort what this search found."
      foot={(
        <BeforeYouFollow side="prabhupada" className="asp-dig-foot">
          These are passages, not the whole teaching. Read each one in full, and speak with your <YourGuru /> before you follow it.
        </BeforeYouFollow>
      )}
      back={{ long: "Back to the answer", short: "Answer" }}
      onBack={onBack}
    />
  );
}
