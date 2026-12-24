/**
 * select.ts — What is shown in full, and what goes to Dig Deeper.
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
 * If it is a paragraph of the purport, the others stay in Dig Deeper.
 *
 * Nothing else is taken away, with one exception: a letter without a receiver or
 * a date cannot be framed as correspondence, and unframed it reads as a rule for
 * everyone.
 */
import type { RankedCandidate } from "@/app/lib/search-v2/rerank";

/** Passages shown in full. */
export const MAIN_TIER_MAX = 20;

export interface SelectionResult {
  main: RankedCandidate[];
  additional: RankedCandidate[];
  /** Pieces already shown inside a verse card of the main list. */
  shownInside: number;
  /** Letters that cannot be labelled honestly. */
  unlabellable: number;
}

export function isLabellable(c: RankedCandidate): boolean {
  if (c.source_type !== "letter") return true;
  return Boolean((c.recipient || "").trim()) && Boolean((c.occurred_on || "").trim());
}

/**
 * What "the same card" means for a piece, or null when it stands alone. On the
 * ācāryas' shelf each commentary on a verse is a text of its own: Jīva Gosvāmī
 * and Viśvanātha Cakravartī on one verse are two cards.
 */
function cardOf(c: RankedCandidate): string | null {
  if (c.source_type !== "verse" && c.source_type !== "purport") return null;
  const { piece } = c;
  if (piece.collection === "acharyas" && c.source_type === "purport") return piece.text_id;
  return piece.verse_id;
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
    const shown = card ? cards.get(card) : undefined;
    // Only a card that prints the purport covers the purport's paragraphs.
    if (shown?.source_type === "verse" && shown.piece.collection === "prabhupada") {
      shownInside += 1;
      return false;
    }
    return true;
  });

  return { main, additional, shownInside, unlabellable: ranked.length - labellable.length };
}
