/**
 * select.ts — What stands on the answer page, and what waits in Dig Deeper.
 *
 *   main list     the first 20 in the reranker's order, verses named by the
 *                 visitor ahead of everything
 *   Dig Deeper    every other passage, in the SAME order
 *
 * ONE CARD FOR ONE VERSE. A verse's translation and the paragraphs of its
 * purport are separate pieces, so a good verse can come back five times and
 * push four other teachings off the page. The best-judged piece of a verse takes
 * its place in the main list. If that piece is the translation, its card already
 * shows the whole purport, and the verse's other pieces are not listed again.
 * If it is a paragraph of the purport, the others stay in Dig Deeper, where the
 * same holds: after the card of a verse, nothing of its purport comes again.
 *
 * Nothing else is taken away, with one exception: a letter without a receiver or
 * a date cannot be framed as correspondence, and unframed it reads as a rule for
 * everyone.
 */
import type { RankedCandidate } from "@/app/lib/search-v2/rerank";

/** Passages on the answer page. */
export const MAIN_TIER_MAX = 20;

export interface SelectionResult {
  main: RankedCandidate[];
  additional: RankedCandidate[];
  /** Pieces already shown inside a verse card. */
  shownInside: number;
  /** Letters that cannot be labelled honestly. */
  unlabellable: number;
}

export function isLabellable(c: RankedCandidate): boolean {
  if (c.source_type !== "letter") return true;
  return Boolean((c.recipient || "").trim()) && Boolean((c.occurred_on || "").trim());
}

/** What "the same card" means for a piece, or null when it stands alone. */
function cardOf(c: RankedCandidate): string | null {
  return c.source_type === "verse" || c.source_type === "purport" ? c.piece.verse_id : null;
}

/**
 * The ācāryas' shelf: everything that was judged is shown in full, twenty at a
 * time, so there is no second list. The page joins the pieces of one commentary
 * into one card (advanced.ts).
 */
export function selectEverything(ranked: RankedCandidate[]): SelectionResult {
  return {
    main: [...ranked.filter((c) => c.pinned), ...ranked.filter((c) => !c.pinned)],
    additional: [],
    shownInside: 0,
    unlabellable: 0,
  };
}

export function selectPassages(ranked: RankedCandidate[], max = MAIN_TIER_MAX): SelectionResult {
  const labellable = ranked.filter(isLabellable);
  const ordered = [...labellable.filter((c) => c.pinned), ...labellable.filter((c) => !c.pinned)];

  const main: RankedCandidate[] = [];
  const cards = new Map<string, RankedCandidate>();
  for (const c of ordered) {
    if (main.length >= max) break;
    const card = cardOf(c);
    if (card && cards.has(card)) continue;
    if (card) cards.set(card, c);
    main.push(c);
  }

  const inMain = new Set(main.map((c) => c.passage_key));
  let shownInside = 0;
  const additional = labellable.filter((c) => {
    if (inMain.has(c.passage_key)) return false;
    const card = cardOf(c);
    // Only a card that prints the purport covers the purport's paragraphs.
    if (card && cards.get(card)?.source_type === "verse") {
      shownInside += 1;
      return false;
    }
    if (card && c.source_type === "verse") cards.set(card, c);
    return true;
  });

  return { main, additional, shownInside, unlabellable: ranked.length - labellable.length };
}
