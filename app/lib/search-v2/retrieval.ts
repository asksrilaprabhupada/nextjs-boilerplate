/**
 * retrieval.ts — The searches, all at once.
 *
 *   by meaning   the question's vector against every piece's vector
 *   by words     the question as typed; the library knows ~169,000 spellings
 *   by topic     the tags the language model picked from the library's list
 *
 * The visitor's own words start immediately. The language model's reading of the
 * question (a corrected spelling, tags) adds its own searches when it arrives,
 * and takes nothing away. Those have a common end (helpUntilMs): what is not
 * there by then is left out, and the visitor does not wait for it.
 *
 * FAILURE IS NEVER EMPTINESS. A search that fails is named in `failedLanes` and
 * the page says so. If not one search could be made, this throws and the visitor
 * sees an honest error, never "no passages found".
 */
import { EmbeddingError, embedQueries, VOYAGE_CONTEXT_MODEL } from "@/app/lib/03-embed";
import { SEARCH_CONFIG } from "@/app/lib/search-v2/config";
import {
  isSearchError,
  SearchInfrastructureError,
  type SearchSourceFailureSummary,
} from "@/app/lib/search-v2/errors";
import type { RankedList } from "@/app/lib/search-v2/fusion";
import {
  searchMeaning,
  searchTags,
  searchWords,
  type SearchScope,
} from "@/app/lib/search-v2/library";
import type { DegradationLog, RpcCapableClient, RpcContext } from "@/app/lib/search-v2/rpc";
import type { Understanding } from "@/app/lib/search-v2/understand";
import { TooSlowError, within } from "@/app/lib/search-v2/within";
import type { DegradedSource, FriendlySearchLane } from "@/app/lib/types/01-search";

type Lane = "meaning" | "words" | "topic";

const FRIENDLY: Record<Lane, FriendlySearchLane> = {
  meaning: "Search by meaning",
  words: "Search by words",
  topic: "Search by topic",
};

export interface RetrievalInput {
  db: RpcCapableClient;
  question: string;
  /** Which shelf, and which of its sources when not all. */
  scope: SearchScope;
  /** Already running; the visitor's own words do not wait for it. */
  understanding: Promise<Understanding>;
  requestId: string;
  degraded: DegradationLog;
  /** Test seam. */
  embed?: (texts: string[]) => Promise<number[][]>;
}

export interface RetrievalResult {
  lists: RankedList[];
  understanding: Understanding;
  /** Searches that could not be made: a name a visitor understands, and a short code. */
  failedLanes: DegradedSource[];
  /** Milliseconds each search took, by name. */
  laneDurationsMs: Record<string, number>;
  embeddingModel: string;
}

export async function retrieve(input: RetrievalInput): Promise<RetrievalResult> {
  const { db, question, scope, requestId, degraded } = input;
  const embed = input.embed ?? embedQueries;
  const { weights, perLane, helpUntilMs, helpAtLeastMs } = SEARCH_CONFIG;
  const begun = performance.now();

  const lists: RankedList[] = [];
  const laneDurationsMs: Record<string, number> = {};
  const failed = new Map<Lane, string>();
  const failures: SearchSourceFailureSummary[] = [];

  /**
   * A visitor is told that a KIND of search was missing only when it failed for
   * their own words. A lost second reading is recorded, but it is no such gap.
   */
  const markFailed = (lane: Lane, name: string, code: string): void => {
    if (!name.endsWith("_corrected")) failed.set(lane, code);
  };

  /** Runs one search. A failure is recorded and leaves the others alone. */
  const run = async (
    lane: Lane,
    name: string,
    weight: number,
    search: (ctx: RpcContext) => Promise<string[]>,
  ): Promise<void> => {
    const stage = `retrieval:${name}`;
    const started = performance.now();
    try {
      const ids = await search({ stage, requestId });
      lists.push({ name, weight, ids });
    } catch (err) {
      const known = isSearchError(err) ? err : null;
      const tooSlow = err instanceof TooSlowError;
      const code = known?.databaseCode ?? known?.transportCode
        ?? (tooSlow ? "too_slow" : err instanceof EmbeddingError ? err.code : "unknown");
      markFailed(lane, name, code);
      degraded.record(stage, name, { code });
      failures.push({
        source: name,
        stage,
        databaseCode: known?.databaseCode ?? null,
        transportCode: known?.transportCode ?? null,
        internalCode: known ? null : tooSlow ? "too_slow" : "unexpected",
        attemptCount: known?.attemptCount ?? 0,
        durationMs: Math.round(performance.now() - started),
      });
    } finally {
      laneDurationsMs[name] = Math.round(performance.now() - started);
    }
  };

  /** The question's vector, or null when the embedding service is not there. */
  const questionVector = async (): Promise<number[] | null> => {
    const started = performance.now();
    let code = "embedding_empty";
    try {
      const [vector] = await embed([question]);
      if (vector?.length) return vector;
    } catch (err) {
      code = err instanceof EmbeddingError ? err.code : "embedding_unknown";
    } finally {
      laneDurationsMs.embedding = Math.round(performance.now() - started);
    }
    markFailed("meaning", "embedding", code);
    degraded.record("retrieval:embedding", "voyage", { code });
    return null;
  };

  const vector = questionVector();
  const ownWords = [
    vector.then((v) =>
      v ? run("meaning", "meaning", weights.meaning, (ctx) => searchMeaning(db, v, scope, perLane, ctx)) : undefined),
    run("words", "words", weights.words, (ctx) => searchWords(db, question, scope, perLane, ctx)),
  ];

  const understanding = await input.understanding;
  const { corrected, understandingTags, practiceTags } = understanding;
  const helpEnds = Math.max(begun + helpUntilMs, performance.now() + helpAtLeastMs);
  const help = <T>(work: Promise<T>): Promise<T> => within(work, Math.max(1, helpEnds - performance.now()));
  const added: Promise<void>[] = [];
  if (corrected) {
    added.push(
      run("meaning", "meaning_corrected", weights.correctedMeaning, (ctx) =>
        help(embed([corrected]).then(([v]) => {
          if (!v?.length) throw new EmbeddingError("embedding_empty");
          return searchMeaning(db, v, scope, perLane, ctx);
        }))),
      run("words", "words_corrected", weights.correctedWords, (ctx) =>
        help(searchWords(db, corrected, scope, perLane, ctx))),
    );
  }
  if (understandingTags.length + practiceTags.length > 0) {
    added.push(
      run("topic", "tags", weights.tags, (ctx) =>
        help(vector.then((v) =>
          searchTags(db, { understanding: understandingTags, practice: practiceTags }, v, scope, perLane, ctx)))),
    );
  }
  await Promise.all([...ownWords, ...added]);

  if (lists.length === 0) {
    throw new SearchInfrastructureError("No search of the library could be made", {
      requestId,
      stage: "retrieval",
      source: "library",
      attemptCount: failures.reduce((sum, f) => sum + f.attemptCount, 0),
      databaseCode: failures.find((f) => f.databaseCode)?.databaseCode ?? null,
      transportCode: failures.find((f) => f.transportCode)?.transportCode ?? null,
      sourceFailures: failures,
    });
  }

  return {
    lists,
    understanding,
    failedLanes: (["meaning", "words", "topic"] as const).flatMap((lane) => {
      const reason = failed.get(lane);
      return reason ? [{ source: FRIENDLY[lane], reason }] : [];
    }),
    laneDurationsMs,
    embeddingModel: VOYAGE_CONTEXT_MODEL,
  };
}
