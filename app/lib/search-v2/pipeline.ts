/**
 * pipeline.ts — One question's way through the library.
 *
 *   own words ─┬─ search by meaning ─┐
 *              └─ search by words  ──┤
 *   language model: spelling, tags   ├─ join → read → judge → choose → check
 *              ├─ corrected question ┤
 *              └─ search by topic  ──┘
 *
 * ONE ROAD. Every question takes it: there is no mode, no flag and no classifier
 * that picks another. A verse the visitor names ("BG 2.13") is looked up beside
 * the searches and stands first on the page whatever the ranking says.
 *
 * No model writes a word a visitor reads. The language model repairs spelling
 * and picks tags from a fixed list; the reranker orders passages. The words come
 * from the library, read twice and compared (verify.ts).
 */
import { extractQueryTerms } from "@/app/lib/10-passage-fold";
import { commentaryPlaces, sourceKey } from "@/app/lib/search-v2/acharyas";
import { geminiQueryPlannerModel, SEARCH_CONFIG, searchPipelineVersion } from "@/app/lib/search-v2/config";
import { dedupeCandidates } from "@/app/lib/search-v2/dedup";
import { fuse } from "@/app/lib/search-v2/fusion";
import { findCommentaries, findVerse, readPieces, type Shelf } from "@/app/lib/search-v2/library";
import { candidateFrom, type Candidate } from "@/app/lib/search-v2/passage";
import { verseAddressesIn, type VerseAddress } from "@/app/lib/search-v2/reference";
import {
  rerankUnified,
  type RankedCandidate,
  type RerankInput,
  type RerankOutcome,
} from "@/app/lib/search-v2/rerank";
import { retrieve } from "@/app/lib/search-v2/retrieval";
import { DegradationLog, type DegradedStage, type RpcCapableClient, type RpcContext } from "@/app/lib/search-v2/rpc";
import { selectEverything, selectPassages } from "@/app/lib/search-v2/select";
import { makeSnippet } from "@/app/lib/search-v2/snippet";
import { understandQuestion, type UnderstandInput, type Understanding } from "@/app/lib/search-v2/understand";
import { readAndVerify, type VerifiedPassage } from "@/app/lib/search-v2/verify";
import { reportOf } from "@/app/lib/search-v2/report";
import type { DegradedSource, SearchReport } from "@/app/lib/types/01-search";

export type PipelineStage =
  | "planning"
  | "retrieving"
  | "fusing"
  | "reranking"
  | "selecting"
  | "verifying"
  | "organizing"
  | "complete"
  | "degraded";

/** Live counts for the waiting screen. */
export interface PipelineStageInfo {
  /** Passages found so far. */
  found?: number;
  /** Passages chosen for the page. */
  kept?: number;
}

export type OnPipelineStage = (stage: PipelineStage, info?: PipelineStageInfo) => void;

/**
 * A search's own record, for the server log. No secret, and no question: only
 * its length.
 */
export interface SearchTelemetry {
  requestId: string;
  pipelineVersion: string;
  shelf: Shelf;
  /** Sources the search was kept to; null for the whole shelf. */
  sources: number | null;
  questionLength: number;
  /** Whether the spelling was changed, and which tags were picked. */
  corrected: boolean;
  understandingTags: string[];
  practiceTags: string[];
  understandFailure: string | null;
  understandUsage: Understanding["usage"];
  /** Pieces each search brought back, by name. */
  found: Record<string, number>;
  laneDurationsMs: Record<string, number>;
  joined: number;
  judged: number;
  junkDropped: number;
  duplicatesCollapsed: number;
  reranked: boolean;
  main: number;
  additional: number;
  shownInside: number;
  unlabellable: number;
  /** Verses the question names ("BG 2.13"), and the pieces opened for them. */
  namedVerses: number;
  namedPieces: number;
  notVerbatim: number;
  degradedStages: DegradedStage[];
  failedLanes: DegradedSource[];
  models: { understand: string; embeddings: string; reranker: string };
  /** What Cohere says it bills for the ranking; null when it said nothing or was not asked. */
  rankingBilled: Record<string, number> | null;
  stageDurationsMs: Record<string, number>;
  totalDurationMs: number;
}

export interface AdditionalPassage {
  candidate: RankedCandidate;
  /** Never cut mid-sentence — see snippet.ts. */
  snippet: string;
}

export interface PipelineOutput {
  /** Shown in full, in the reranker's order. */
  passages: VerifiedPassage[];
  /** Everything else that was found, in the same order. */
  additional: AdditionalPassage[];
  telemetry: SearchTelemetry;
  report: SearchReport;
}

export interface PipelineInput {
  db: RpcCapableClient;
  query: string;
  requestId: string;
  shelf?: Shelf;
  /** Keeps the search to some sources of the shelf (Advanced and its filters). */
  onlyFrom?: string[];
  /** How many passages are read and judged; the usual number when not given. */
  pool?: number;
  onStage?: OnPipelineStage;
  /** Work that the other search of the same question shares (together.ts), and test seams. */
  understand?: (input: UnderstandInput) => Promise<Understanding>;
  embed?: (texts: string[]) => Promise<number[][]>;
  rerank?: (input: RerankInput) => Promise<RerankOutcome>;
}

/** Shorter than this is a stray heading or a greeting, not a teaching. */
const JUNK_FLOOR_CHARS = 60;

/** Pieces of commentary that a named verse may put first. */
const PINNED_MAX = 90;

/**
 * What stands first when the visitor names a verse: on Śrīla Prabhupāda's shelf
 * the verse itself, on the ācāryas' shelf what they wrote about it.
 */
async function namedPieces(
  db: RpcCapableClient,
  shelf: Shelf,
  { place, verse }: VerseAddress,
  ctx: RpcContext,
): Promise<string[]> {
  if (shelf === "prabhupada") {
    const found = await findVerse(db, place, verse, ctx);
    return found ? [found.id] : [];
  }
  const places = commentaryPlaces(place);
  return places.length > 0 ? findCommentaries(db, places, verse, ctx) : [];
}

function isJunk(c: Candidate): boolean {
  return !c.pinned && c.source_type !== "verse" && c.retrieval_text.trim().length < JUNK_FLOOR_CHARS;
}

export async function runSearchV2(input: PipelineInput): Promise<PipelineOutput> {
  const { db, query, requestId, onlyFrom, onStage } = input;
  const shelf = input.shelf ?? "prabhupada";
  const degraded = new DegradationLog(requestId);
  const started = performance.now();
  const stageDurationsMs: Record<string, number> = {};
  const timed = async <T>(stage: string, work: () => Promise<T>): Promise<T> => {
    const t0 = performance.now();
    try {
      return await work();
    } finally {
      stageDurationsMs[stage] = Math.round(performance.now() - t0);
    }
  };

  // ── understand + search, side by side ──
  onStage?.("planning");
  const understanding = (input.understand ?? understandQuestion)({ db, question: query, requestId })
    .then((u) => {
      onStage?.("retrieving");
      return u;
    });

  const named = verseAddressesIn(query);
  const pinnedIds = Promise.all(named.map(async (address) => {
    try {
      return await namedPieces(db, shelf, address, { stage: "retrieval:named_verse", requestId });
    } catch (err) {
      // The searches may still find the verse; the page says something was missing.
      degraded.record("retrieval:named_verse", shelf === "prabhupada" ? "find_verse" : "find_commentaries", err);
      return [];
    }
  })).then((ids) => ids.flat().slice(0, PINNED_MAX));

  const [found, pinned] = await timed("retrieving", () =>
    Promise.all([
      retrieve({ db, question: query, scope: { shelf, onlyFrom }, understanding, requestId, degraded, embed: input.embed }),
      pinnedIds,
    ]));
  const understood = found.understanding;
  if (understood.failure) {
    degraded.record("understanding", "gemini", { code: understood.failure });
  } else if (understood.tagListMissing && understood.usage.attempts > 0) {
    degraded.record("understanding", "tag_list", { code: "tag_list_missing" });
  }

  // ── join, and read the best in full ──
  const joined = fuse(found.lists);
  onStage?.("fusing", { found: joined.length });
  const points = new Map(joined.map((p) => [p.id, p.points]));
  const poolIds = [...new Set([...pinned, ...joined.slice(0, input.pool ?? SEARCH_CONFIG.pool).map((p) => p.id)])];
  const pieces = await timed("reading", () =>
    readPieces(db, poolIds, false, { stage: "reading", requestId }));
  const allowed = onlyFrom ? new Set(onlyFrom) : null;
  const candidates = poolIds.flatMap((id) => {
    const piece = pieces.get(id);
    // A verse opened by its name obeys the filters like everything else.
    return piece && (!allowed || allowed.has(sourceKey(piece))) ? [candidateFrom(piece, points.get(id) ?? 0, pinned.includes(id))] : [];
  });
  const readable = candidates.filter((c) => !isJunk(c));
  const deduped = dedupeCandidates(readable);

  // ── judge: the whole pool, against the visitor's own question ──
  onStage?.("reranking", { found: deduped.candidates.length });
  const rerank = await timed("reranking", () =>
    (input.rerank ?? rerankUnified)({ question: query, candidates: deduped.candidates, requestId }));
  if (rerank.degradedReason) {
    degraded.record("reranking", "cohere", { code: rerank.degradedReason });
  }

  // ── choose, then read once more and compare ──
  onStage?.("selecting", { found: deduped.candidates.length });
  const selection = (shelf === "prabhupada" ? selectPassages : selectEverything)(rerank.ranked);
  onStage?.("verifying", { kept: selection.main.length });
  const checked = await timed("verifying", () => readAndVerify(db, selection.main, requestId));
  // One passage fewer is the check doing its work, not a part of the search that failed: it is counted
  // (droppedBlocks), and searching again would not bring it back. No passage left at all is a failure.
  if (checked.dropped.length > 0 && checked.verified.length === 0) {
    degraded.record("verifying", "library", { code: `dropped_${checked.dropped.length}` });
  }

  const terms = extractQueryTerms(query);
  const additional = selection.additional.map((candidate) => ({
    candidate,
    snippet: makeSnippet(candidate.piece.body, 220, terms),
  }));

  onStage?.("organizing", { kept: checked.verified.length });
  const degradedStages = degraded.list();
  onStage?.(degradedStages.length > 0 ? "degraded" : "complete");

  const telemetry: SearchTelemetry = {
    requestId,
    pipelineVersion: searchPipelineVersion(),
    shelf,
    sources: onlyFrom?.length ?? null,
    questionLength: query.length,
    corrected: understood.corrected !== null,
    understandingTags: understood.understandingTags,
    practiceTags: understood.practiceTags,
    understandFailure: understood.failure,
    understandUsage: understood.usage,
    found: Object.fromEntries(found.lists.map((l) => [l.name, l.ids.length])),
    laneDurationsMs: found.laneDurationsMs,
    joined: joined.length,
    judged: rerank.documentCount,
    junkDropped: candidates.length - readable.length,
    duplicatesCollapsed: deduped.stats.exactCollapsed + deduped.stats.containedCollapsed,
    reranked: rerank.reranked,
    main: checked.verified.length,
    additional: additional.length,
    shownInside: selection.shownInside,
    unlabellable: selection.unlabellable,
    namedVerses: named.length,
    namedPieces: pinned.length,
    notVerbatim: checked.dropped.length,
    degradedStages,
    failedLanes: found.failedLanes,
    models: {
      understand: geminiQueryPlannerModel(),
      embeddings: found.embeddingModel,
      reranker: rerank.model,
    },
    rankingBilled: rerank.billed,
    stageDurationsMs,
    totalDurationMs: Math.round(performance.now() - started),
  };
  console.info(JSON.stringify({ level: "info", event: "search.complete", ...telemetry }));

  return { passages: checked.verified, additional, telemetry, report: reportOf(telemetry) };
}
