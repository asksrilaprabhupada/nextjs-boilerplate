/**
 * 06-acharya-card.tsx — One passage of a previous ācārya
 *
 * First the one who speaks, then where it stands and who translated it, then the
 * words. The names come from app/lib/search-v2/acharyas.ts, which decides whose
 * words a text holds; a text without a known writer says so. When several parts
 * of one commentary were found, the best stands here and the others open in
 * reading order, with "…" where the book has more in between.
 *
 * Without an `index` it is a line of Dig Deeper: the same passage with a preview
 * of one or two sentences, until somebody opens it.
 */
"use client";

import { useState, type ReactNode } from "react";
import { CitationPill } from "./04-citation-bar";
import ReadingText, { answerWords, isLong } from "./08-reading-text";
import { buildAcharyaCopyText } from "@/app/lib/23-passage-copy";
import { makeSnippet } from "@/app/lib/search-v2/snippet";
import type { AdvancedPassage } from "@/app/lib/types/02-advanced";

interface Props {
  p: AdvancedPassage;
  /** Its place in the answer. Not given in Dig Deeper. */
  index?: number;
  queryTerms: string[];
  /** Only on /review: what stands below the passage. */
  under?: ReactNode;
}

export default function AcharyaCard({ p, index, queryTerms, under }: Props) {
  const [open, setOpen] = useState(false);
  const more = p.parts.length > 1;
  const words = answerWords(p.text);
  const line = index === undefined;
  const preview = line ? makeSnippet(words, 220, queryTerms) : "";
  const long = line ? preview !== words.replace(/\s+/g, " ").trim() : isLong(words);
  const where = `${p.acharya}, ${p.place.title}${p.place.after}`;
  const shown = open && more ? p.parts.map((part) => (part.gap ? `… ${part.text}` : part.text)).join("\n\n") : p.text;

  return (
    <article className={line ? "asp-aline" : "asp-acard"} aria-label={line ? where : `Passage ${index + 1}`}>
      <div className="asp-acard-head">
        {!line && <span aria-hidden="true" className="asp-acard-idx">{String(index + 1).padStart(2, "0")}</span>}
        <div>
          <h2>{p.acharya}</h2>
          <p className="asp-acard-place">
            {p.place.before}<em>{p.place.title}</em>{p.place.after}
            {p.translator && <> <span className="asp-acard-by">Translated by {p.translator}</span></>}
          </p>
        </div>
      </div>
      {p.note && <p className="asp-passage-note">{p.note}</p>}

      {open && more ? (
        p.parts.map((part, i) => (
          <div key={i} className="asp-acard-words" data-gap={part.gap ? "true" : undefined}>
            {part.gap && <p className="asp-acard-gap" aria-label="More text stands in between in the book">…</p>}
            <ReadingText text={answerWords(part.text)} linesKept queryTerms={queryTerms} />
          </div>
        ))
      ) : line && !open ? (
        <p className="asp-row-text">{preview}</p>
      ) : (
        <div className="asp-acard-words"><ReadingText text={words} linesKept queryTerms={queryTerms} folded={long && !open} /></div>
      )}
      {(more || long) && (
        <button type="button" className="asp-fold-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less ↑" : more ? `Show all ${p.parts.length} parts that were found ↓` : line ? "Read the whole passage ↓" : "Read in full ↓"}
        </button>
      )}
      {p.alsoIn.length > 0 && <p className="asp-also">The same words also stand in: {p.alsoIn.join("; ")}.</p>}

      <CitationPill
        parts={{ medal: p.medal, num: p.number, source: p.place.title }}
        link={p.url ? {
          href: p.url,
          text: p.opens === "words" ? "Read in full" : "Get the book",
          label: p.opens === "words" ? `Read ${where} in full (opens in a new tab)` : `Get the book: ${p.place.title} (opens in a new tab)`,
        } : null}
        copy={buildAcharyaCopyText(p, shown)}
      />
      {under}
    </article>
  );
}
