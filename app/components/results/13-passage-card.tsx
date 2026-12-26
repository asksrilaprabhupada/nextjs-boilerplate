/**
 * 13-passage-card.tsx — One passage of Śrīla Prabhupāda
 *
 * The same card on the answer page, in Dig Deeper and on /review: its place in the
 * answer (or, in Dig Deeper, who speaks), its label, its words, and the citation
 * bar. A long passage folds and opens in place; it is never cut. How the words are
 * set is decided in 08-reading-text.tsx, which changes none of them.
 */
"use client";

import { useState, type ReactNode } from "react";
import CitationBar from "./04-citation-bar";
import ReadingText, { answerWords, isLong, VerseItself } from "./08-reading-text";
import { stripPurportBoilerplate } from "@/app/lib/09-purport-format";
import type { SearchPassage } from "@/app/lib/types/01-search";

/** The words a card shows, as copied with its reference. */
function fullTextFor(p: SearchPassage): string {
  if (p.type === "verse") {
    const parts: string[] = [];
    if (p.text?.trim()) parts.push(p.text.trim());
    const pur = stripPurportBoilerplate(p.purport || "").trim();
    if (pur) parts.push(pur);
    return parts.join("\n\n");
  }
  return (p.text || "").trim();
}

/** Everything of a passage below its heading. */
export function PassageWords({ p, queryTerms, glint = false }: { p: SearchPassage; queryTerms: string[]; glint?: boolean }) {
  const [open, setOpen] = useState(false);

  let words: ReactNode;
  if (p.type === "verse") {
    const purport = answerWords(p.purport || "");
    const long = isLong(purport);
    words = (
      <>
        <VerseItself sanskrit={p.sanskrit} transliteration={p.transliteration} />
        <div className="asp-ptext"><ReadingText text={answerWords(p.text || "")} queryTerms={queryTerms} /></div>
        {purport && (
          <div className="asp-purport">
            {p.purportLabel && <p className="asp-passage-label">{p.purportLabel}</p>}
            <div className="asp-body"><ReadingText text={purport} queryTerms={queryTerms} folded={long && !open} /></div>
            {long && (
              <button type="button" className="asp-fold-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                {open ? "Show less ↑" : "Read the full purport ↓"}
              </button>
            )}
          </div>
        )}
      </>
    );
  } else {
    const body = answerWords(p.text || "");
    const long = isLong(body);
    words = (
      <>
        <div className="asp-body"><ReadingText text={body} talk={p.type === "lecture"} queryTerms={queryTerms} folded={long && !open} /></div>
        {long && (
          <button type="button" className="asp-fold-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Show less ↑" : "Read in full ↓"}
          </button>
        )}
      </>
    );
  }

  return (
    <>
      {p.provenanceNote && <p className="asp-passage-note">{p.provenanceNote}</p>}
      {p.contextNotice && <p className="asp-passage-context">{p.contextNotice}</p>}
      {words}
      {p.alsoAppearsIn > 0 && (
        <p className="asp-also">
          This passage also appears in {p.alsoAppearsIn} other {p.alsoAppearsIn === 1 ? "place" : "places"}.
        </p>
      )}
      <CitationBar passage={p} copyText={fullTextFor(p)} glint={glint} />
    </>
  );
}

/** A passage on the answer page, with its place in the answer. The first one is the lead card. */
export default function PassageCard({ p, index, queryTerms, hidden, under }: {
  p: SearchPassage;
  index: number;
  queryTerms: string[];
  hidden: boolean;
  /** Only on /review: what stands below the passage. */
  under?: ReactNode;
}) {
  const lead = index === 0;
  return (
    <article
      id={`source-${index}`}
      className={`asp-passage${lead ? " asp-passage-lead" : ""} asp-rise`}
      style={{ animationDelay: `${300 + Math.min(index, 6) * 70}ms` }}
      aria-label={`Passage ${index + 1}`}
      data-passage-type={p.type}
      hidden={hidden}
      tabIndex={-1}
    >
      <div className="asp-passage-head">
        <span aria-hidden="true" className="asp-passage-idx">{String(index + 1).padStart(2, "0")}</span>
        {p.label && <p className="asp-passage-label">{p.label}</p>}
      </div>
      <PassageWords p={p} queryTerms={queryTerms} glint={lead} />
      {under}
    </article>
  );
}
