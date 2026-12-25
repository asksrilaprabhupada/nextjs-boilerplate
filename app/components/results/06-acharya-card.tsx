/**
 * 06-acharya-card.tsx — One passage of a previous ācārya
 *
 * First the one who speaks, then where it stands and who translated it, then the
 * words. The names come from app/lib/search-v2/acharyas.ts, which decides whose
 * words a text holds; a text without a known writer says so. When several parts
 * of one commentary were found, the best stands here and the others open in
 * reading order, with "…" where the book has more in between.
 */
"use client";

import { useState, type ReactNode } from "react";
import { CitationPill } from "./04-citation-bar";
import { buildFoldPreviewHtml, buildSectionText, highlightParagraphsHtml } from "@/app/lib/10-passage-fold";
import { buildAcharyaCopyText } from "@/app/lib/23-passage-copy";
import type { AdvancedPassage } from "@/app/lib/types/02-advanced";

interface Props {
  p: AdvancedPassage;
  index: number;
  queryTerms: string[];
  /** Only on /review: what stands below the passage. */
  under?: ReactNode;
}

export default function AcharyaCard({ p, index, queryTerms, under }: Props) {
  const [open, setOpen] = useState(false);
  const more = p.parts.length > 1;
  const whole = (text: string) => highlightParagraphsHtml(buildSectionText(text), undefined, queryTerms, "prose");
  const preview = buildFoldPreviewHtml({ type: "prose", text: p.text, queryTerms });
  const where = `${p.acharya}, ${p.place.title}${p.place.after}`;
  const shown = open && more ? p.parts.map((part) => (part.gap ? `… ${part.text}` : part.text)).join("\n\n") : p.text;

  return (
    <article className="asp-acard" aria-label={`Passage ${index + 1}`} data-nr={index + 1}>
      <div className="asp-acard-head">
        <span aria-hidden="true" className="asp-acard-idx">{String(index + 1).padStart(2, "0")}</span>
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
            <div dangerouslySetInnerHTML={{ __html: whole(part.text) }} />
          </div>
        ))
      ) : (
        <div className="asp-acard-words" dangerouslySetInnerHTML={{ __html: open || !preview.truncated ? whole(p.text) : preview.previewHtml }} />
      )}
      {(more || preview.truncated) && (
        <button type="button" className="asp-fold-btn" data-tell="read" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less ↑" : more ? `Show all ${p.parts.length} parts that were found ↓` : "Read in full ↓"}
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
