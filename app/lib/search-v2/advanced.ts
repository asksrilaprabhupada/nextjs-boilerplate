/**
 * advanced.ts — One question, asked in the books of the previous ācāryas.
 *
 * The same road as every search (pipeline.ts), on the other shelf, with two
 * differences. It is kept to a list of sources, so that filters work inside the
 * search and not on its leftovers, and unsigned notes of editors never appear.
 * And everything that was judged is shown in full: there is no second list.
 *
 * ONE CARD FOR ONE COMMENTARY. A long commentary on one verse is several pieces.
 * Its best-judged piece makes the card; the others that were found wait inside
 * it, in reading order, with a sign where the book has more in between.
 */
import { extractQueryTerms } from "@/app/lib/10-passage-fold";
import {
  buildShelf,
  describe,
  fitOf,
  isMixedText,
  knownChoice,
  sourcesFor,
  type AcharyaShelf,
} from "@/app/lib/search-v2/acharyas";
import { SearchInfrastructureError } from "@/app/lib/search-v2/errors";
import { readShelf, type Piece, type ShelfRow } from "@/app/lib/search-v2/library";
import { linkOf } from "@/app/lib/search-v2/passage";
import { runSearchV2, type PipelineInput } from "@/app/lib/search-v2/pipeline";
import type { RpcCapableClient } from "@/app/lib/search-v2/rpc";
import type { VerifiedPassage } from "@/app/lib/search-v2/verify";
import type {
  AdvancedPart,
  AdvancedPassage,
  AdvancedResults,
  FilterChoice,
} from "@/app/lib/types/02-advanced";

/* ── the list of books ────────────────────────────────────────────────────── */

const SHELF_KEPT_MS = 60 * 60 * 1000;
let keptShelf: { shelf: AcharyaShelf; until: number } | null = null;

/** What stands on the ācāryas' shelf. An empty list is a fault, never "no books". */
export async function readAcharyaShelf(db: RpcCapableClient, requestId: string): Promise<ShelfRow[]> {
  const context = { stage: "shelf", source: "read_shelf", requestId };
  const rows = await readShelf(db, "acharyas", context);
  if (rows.length === 0) throw new SearchInfrastructureError("read_shelf gave no books", context);
  return rows;
}

/** Books are added rarely, so one copy is kept in memory for an hour. */
export async function loadShelf(input: Pick<AdvancedInput, "db" | "requestId" | "shelfRows">): Promise<AcharyaShelf> {
  if (keptShelf && keptShelf.until > Date.now()) return keptShelf.shelf;
  const rows = await (input.shelfRows?.() ?? readAcharyaShelf(input.db, input.requestId));
  const shelf = buildShelf(rows);
  keptShelf = { shelf, until: Date.now() + SHELF_KEPT_MS };
  return shelf;
}

/** For tests. */
export function forgetShelf(): void {
  keptShelf = null;
}

/* ── cards ────────────────────────────────────────────────────────────────── */

/** Pieces with the same key belong on one card. */
function cardKey(piece: Piece): string {
  if (piece.kind === "translation") return piece.verse_id ?? piece.id;
  if (piece.kind === "purport" || piece.kind === "commentary") return piece.text_id ?? piece.id;
  return piece.id;
}

function partsOf(pieces: Piece[]): AdvancedPart[] {
  if (pieces.length < 2) return [];
  return [...pieces]
    .sort((a, b) => a.piece - b.piece)
    .map((piece, i, all) => ({
      text: piece.body.trim(),
      gap: i > 0 && piece.piece !== all[i - 1].piece + 1,
    }));
}

/** The passages, in their order, joined into cards. */
export function toCards(passages: VerifiedPassage[]): AdvancedPassage[] {
  const cards = new Map<string, VerifiedPassage[]>();
  for (const passage of passages) {
    const key = cardKey(passage.piece);
    cards.set(key, [...(cards.get(key) ?? []), passage]);
  }
  return [...cards].map(([id, found]) => {
    const { piece, text, candidate } = found[0];
    const { acharya, place, translator, note, medal, number } = describe(piece);
    // A verse's card prints the whole verse. Where a commentary stands in the
    // same text, that would be pages: such a card prints what was found.
    const whole = piece.kind === "translation" && !isMixedText(piece);
    const url = linkOf(piece);
    const here = `${place.before}${place.title}${place.after}`;
    return {
      id,
      acharya,
      place,
      translator,
      note,
      medal,
      number,
      text: whole ? text : piece.body.trim(),
      parts: whole ? [] : partsOf(found.map((p) => p.piece)),
      alsoIn: [...new Set(candidate.alternates.map((a) => a.reference ?? "").filter((r) => r && r !== here))],
      url,
      opens: url ? (url === piece.book_link ? "book" : "words") : null,
      fit: fitOf(piece),
      score: candidate.rerankScore,
      ...(found.some((p) => p.candidate.pinned) ? { named: true } : {}),
    };
  });
}

/* ── the search ───────────────────────────────────────────────────────────── */

export interface AdvancedInput extends Omit<PipelineInput, "shelf" | "onlyFrom"> {
  choice: FilterChoice;
  /** The list of books from somewhere nearer than the library (a cache). */
  shelfRows?: () => Promise<ShelfRow[]>;
}

export async function runAdvancedSearch(input: AdvancedInput): Promise<AdvancedResults> {
  const { choice, shelfRows, ...pipeline } = input;
  const shelf = await loadShelf({ db: input.db, requestId: input.requestId, shelfRows });
  const chosen = knownChoice(shelf, choice);
  const onlyFrom = sourcesFor(shelf, chosen);
  const common = {
    query: input.query,
    queryTerms: extractQueryTerms(input.query),
    filters: shelf.filters,
    chosen,
    requestId: input.requestId,
  };
  // Filters that exclude each other: nothing to search, and nothing went wrong.
  if (onlyFrom.length === 0) {
    return {
      ...common,
      passages: [],
      droppedBlocks: 0,
      degraded: false,
      retrievalStatus: "complete",
      degradedSources: [],
      rankingUnavailable: false,
    };
  }

  const { passages, telemetry, report } = await runSearchV2({ ...pipeline, shelf: "acharyas", onlyFrom });
  return {
    ...common,
    passages: toCards(passages),
    droppedBlocks: telemetry.notVerbatim,
    degraded: telemetry.degradedStages.length > 0,
    retrievalStatus: telemetry.failedLanes.length > 0 ? "degraded" : "complete",
    degradedSources: telemetry.failedLanes,
    rankingUnavailable: telemetry.degradedStages.some((stage) => stage.stage === "reranking"),
    report,
  };
}
