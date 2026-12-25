/**
 * 03-cinematic-dig-deeper.tsx — Dig Deeper (cinematic redesign)
 *
 * Design: docs/redesign/designs/DigDeeper.dc.html (the phone gets the same page,
 * narrowed). Every other passage THIS SEARCH found — not everything the library
 * holds — browsed through a three-step shelf: 1 Source → 2 Book → 3 Chapter,
 * with a breadcrumb and a "Best match / Book order" toggle. Filters are only
 * source, book, canto or līlā, and chapter: no speaker filter and no topic
 * filter, as the owner decided. Each row shows its label, its sentence-safe
 * snippet, and the citation bar.
 *
 * Book, canto and chapter come from the library itself, with each passage
 * (app/lib/31-dig-deeper.ts sorts and filters them). "Best match" keeps the
 * order of the answer.
 *
 * Also exports the answer page's Dig Deeper card.
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import SiteHeader from "../cinematic/11-site-header";
import SiteFooter from "../cinematic/12-site-footer";
import CitationBar from "./04-citation-bar";
import {
  booksOnShelf,
  chaptersOnShelf,
  countSources,
  filterShelf,
  NO_FILTERS,
  sortShelf,
  type DigFilters,
  type DigOrder,
  type DigSource,
} from "@/app/lib/31-dig-deeper";
import { useAnswerTold } from "@/app/hooks/04-use-answer-told";
import type { AdditionalSearchPassage } from "@/app/lib/types/01-search";

export type { DigSource } from "@/app/lib/31-dig-deeper";

/* ── Sources ────────────────────────────────────────────────────────────── */

const SOURCES: readonly DigSource[] = ["scripture", "lecture", "letter"];
const SOURCE_LABEL: Readonly<Record<DigSource, string>> = {
  scripture: "Books",
  lecture: "Talks and conversations",
  letter: "Letters",
};
const SOURCE_SHORT: Readonly<Record<DigSource, string>> = {
  scripture: "Books",
  lecture: "Talks",
  letter: "Letters",
};

function trueTotalOf(list: readonly AdditionalSearchPassage[], totalCount?: number): number {
  const declared = typeof totalCount === "number" && Number.isFinite(totalCount) ? Math.trunc(totalCount) : list.length;
  return Math.max(list.length, declared);
}

/* ── The answer page's card ─────────────────────────────────────────────── */

export function DigDeeperCard({
  list,
  totalCount,
  onOpen,
}: {
  list: AdditionalSearchPassage[];
  totalCount?: number;
  onOpen: (source?: DigSource) => void;
}) {
  if (list.length === 0) return null;
  const total = trueTotalOf(list, totalCount);
  const counts = countSources(list);
  return (
    <section aria-labelledby="asp-dig-h" className="asp-digcard">
      <p className="asp-kicker">Dig deeper</p>
      <h2 id="asp-dig-h">
        {total.toLocaleString("en-US")} more {total === 1 ? "passage" : "passages"}{" "}
        <em className="asp-grad-em">retrieved in this search</em>
      </h2>
      <p className="asp-digcard-sub">Sorted by source, book and chapter, so you can go straight to the book you want.</p>
      <div className="asp-digcard-actions">
        <button type="button" className="asp-btn-primary" onClick={() => onOpen()}>
          Open Dig Deeper
        </button>
        {SOURCES.filter((source) => counts[source] > 0).map((source) => (
          <button key={source} type="button" className="asp-btn-ghost" onClick={() => onOpen(source)}>
            {SOURCE_SHORT[source]}
          </button>
        ))}
      </div>
    </section>
  );
}

/* ── The Dig Deeper screen ──────────────────────────────────────────────── */

const PAGE_SIZE = 30;
const BOOKS_AT_FIRST = 4;

function Check({ on }: { on: boolean }) {
  return on ? <span aria-hidden="true">✓</span> : null;
}

function Row({ passage, nr }: { passage: AdditionalSearchPassage; nr: number }) {
  return (
    <li className="asp-row" data-nr={nr}>
      {passage.label ? <p className="asp-passage-label">{passage.label}</p> : null}
      {passage.provenanceNote ? <p className="asp-passage-note" style={{ marginTop: 0, marginBottom: 8 }}>{passage.provenanceNote}</p> : null}
      {passage.snippet ? <p className="asp-row-text">{passage.snippet}</p> : null}
      <CitationBar passage={passage} copyText={passage.snippet} />
    </li>
  );
}

export default function DigDeeperPage({
  q,
  list,
  totalCount,
  truncated = false,
  initialSource,
  requestId,
  onBack,
}: {
  q: string;
  list: AdditionalSearchPassage[];
  totalCount?: number;
  truncated?: boolean;
  initialSource?: DigSource | null;
  /** The answer this list belongs to. */
  requestId?: string;
  onBack: () => void;
}) {
  const [filters, setFilters] = useState<DigFilters>(() => ({ ...NO_FILTERS, source: initialSource ?? null }));
  const [order, setOrder] = useState<DigOrder>("best");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [moreBooks, setMoreBooks] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const told = useAnswerTold<HTMLDivElement>("dig", requestId, list.length);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const trueTotal = trueTotalOf(list, totalCount);
  const sourceCounts = useMemo(() => countSources(list), [list]);
  const bookOptions = useMemo(() => booksOnShelf(list), [list]);
  const chapterOptions = useMemo(() => chaptersOnShelf(list, filters.book), [list, filters.book]);
  const sorted = useMemo(() => sortShelf(filterShelf(list, filters), order), [list, filters, order]);
  const visible = sorted.slice(0, shown);

  const change = (next: DigFilters) => {
    setFilters(next);
    setShown(PAGE_SIZE);
  };
  const chooseSource = (source: DigSource) =>
    change({ ...NO_FILTERS, source: filters.source === source ? null : source });
  const chooseBook = (book: string) =>
    change({ ...NO_FILTERS, source: "scripture", book: filters.book === book ? null : book });
  const chooseChapter = (division: string | null, chapter: string | null) => {
    const same = filters.chapter === chapter && filters.division === division;
    change({ ...filters, division: same ? null : division, chapter: same ? null : chapter });
  };
  const clear = () => change({ ...NO_FILTERS });

  const booksToShow = moreBooks || bookOptions.length <= BOOKS_AT_FIRST
    ? bookOptions
    : bookOptions.filter((book, index) => index < BOOKS_AT_FIRST || book === filters.book);

  const crumbs: string[] = [];
  if (filters.source) crumbs.push(SOURCE_LABEL[filters.source]);
  if (filters.book) crumbs.push(filters.book);
  const place = [filters.division, filters.chapter].filter(Boolean).join(" · ");
  if (place) crumbs.push(place);
  const heading = crumbs.length ? crumbs[crumbs.length - 1] : "All sources";
  const status = truncated || trueTotal > list.length
    ? `Showing ${sorted.length.toLocaleString("en-US")} of ${list.length.toLocaleString("en-US")} visible passages · ${trueTotal.toLocaleString("en-US")} retrieved in this search`
    : `Showing ${sorted.length.toLocaleString("en-US")} of ${trueTotal.toLocaleString("en-US")} passages retrieved in this search`;

  return (
    <div className="asp-page" {...told}>
      <section className="asp-dark" aria-label="Dig deeper">
        <div aria-hidden="true" className="asp-layer asp-dig-band-base" />
        <div aria-hidden="true" className="asp-grain" style={{ opacity: 0.1 }} />
        <SiteHeader
          right={
            <button type="button" className="asp-ghost-pill" onClick={onBack} aria-label="Back to the answer">
              <span aria-hidden="true" className="asp-not-phone">← Back to the answer</span>
              <span aria-hidden="true" className="asp-only-phone">← Answer</span>
            </button>
          }
        />
        <div className="asp-dig-head asp-sec">
          <p className="asp-eyebrow asp-rise">Dig deeper</p>
          <h1 ref={headingRef} tabIndex={-1} className="asp-dig-h1 asp-rise" style={{ animationDelay: "80ms", outline: "none" }}>
            {trueTotal.toLocaleString("en-US")} more {trueTotal === 1 ? "passage" : "passages"}{" "}
            <em>retrieved in this search</em>
          </h1>
          <p className="asp-dig-sub asp-rise" style={{ animationDelay: "160ms" }}>
            For “{q}” · Choose a source, then a book, then a chapter.
          </p>
        </div>
      </section>

      <div className="asp-dig-main asp-sec">
        <div className="asp-dig-layout">
          <nav className="asp-shelf" aria-label="Filter passages">
            <p className="asp-shelf-step" id="asp-step-source">1 · Source</p>
            <ul className="asp-shelf-list" aria-labelledby="asp-step-source">
              {SOURCES.filter((source) => sourceCounts[source] > 0).map((source) => (
                <li key={source}>
                  <button type="button" className="asp-f" aria-pressed={filters.source === source} onClick={() => chooseSource(source)}>
                    {SOURCE_LABEL[source]} <Check on={filters.source === source} />
                  </button>
                </li>
              ))}
            </ul>

            {filters.source === "scripture" && bookOptions.length > 0 && (
              <>
                <div className="asp-shelf-rule" />
                <p className="asp-shelf-step" id="asp-step-book">2 · Book</p>
                <ul className="asp-shelf-list" aria-labelledby="asp-step-book">
                  {booksToShow.map((book) => (
                    <li key={book}>
                      <button type="button" className="asp-f" aria-pressed={filters.book === book} onClick={() => chooseBook(book)}>
                        {book} <Check on={filters.book === book} />
                      </button>
                    </li>
                  ))}
                  {bookOptions.length > BOOKS_AT_FIRST && (
                    <li>
                      <button type="button" className="asp-f asp-f-more" aria-expanded={moreBooks} onClick={() => setMoreBooks((open) => !open)}>
                        {moreBooks ? "Show fewer books" : "Show all books"}
                      </button>
                    </li>
                  )}
                </ul>
              </>
            )}

            {filters.book && chapterOptions.length > 0 && (
              <>
                <div className="asp-shelf-rule" />
                <p className="asp-shelf-step" id="asp-step-chapter">3 · Chapter</p>
                <ul className="asp-shelf-list" aria-labelledby="asp-step-chapter">
                  {chapterOptions.map(({ division, chapter }) => {
                    const on = filters.chapter === chapter && filters.division === division;
                    const label = [division, chapter].filter(Boolean).join(" · ");
                    return (
                      <li key={label}>
                        <button type="button" className="asp-f" aria-pressed={on} onClick={() => chooseChapter(division, chapter)}>
                          {label} <Check on={on} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </nav>

          <div className="asp-dig-results">
            <div className="asp-dig-tools">
              <p className="asp-crumbs">
                {crumbs.length === 0 ? (
                  <span>All sources</span>
                ) : (
                  crumbs.map((crumb, index) => (
                    <span key={crumb} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      {index > 0 && <span aria-hidden="true">›</span>}
                      {index === crumbs.length - 1 ? <strong>{crumb}</strong> : crumb}
                    </span>
                  ))
                )}
                {crumbs.length > 0 && (
                  <button type="button" className="asp-crumb-clear" onClick={clear}>
                    Clear
                  </button>
                )}
              </p>
              <div className="asp-order" role="group" aria-label="Order">
                <button type="button" aria-pressed={order === "best"} onClick={() => setOrder("best")}>
                  Best match
                </button>
                <button type="button" aria-pressed={order === "book"} onClick={() => setOrder("book")}>
                  Book order
                </button>
              </div>
            </div>

            <div className="asp-dig-group-head">
              <h2>{heading}</h2>
            </div>
            <p className="asp-dig-status" role="status" aria-live="polite">
              {status}
            </p>

            {sorted.length === 0 ? (
              <div className="asp-panel" style={{ marginTop: 24 }}>
                <p className="asp-panel-title">No passages match this choice</p>
                <p className="asp-panel-text">Choose another source, book or chapter.</p>
                <div className="asp-panel-actions">
                  <button type="button" className="asp-btn-ghost" onClick={clear}>
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <ol className="asp-rows">
                {visible.map((passage) => {
                  const place = list.indexOf(passage);
                  return <Row key={place} passage={passage} nr={place + 1} />;
                })}
              </ol>
            )}

            {sorted.length > visible.length && (
              <div className="asp-dig-more">
                <button type="button" className="asp-btn-ghost" onClick={() => setShown((count) => count + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, sorted.length - visible.length).toLocaleString("en-US")} more
                </button>
              </div>
            )}

            {truncated || trueTotal > list.length ? (
              <p className="asp-dig-foot">
                The visible list was shortened to fit the response. The retrieved count above remains the true count.
              </p>
            ) : null}
            <p className="asp-dig-foot">These are passages, not the whole teaching. Read each one in full before you rely on it.</p>
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
