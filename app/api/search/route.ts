/**
 * route.ts — Search API Route
 *
 * GET /api/search?q=…                  the answer as JSON
 * GET /api/search?q=…&stream=1         progress events, then the same answer
 * GET /api/search?q=…&shelf=acharyas   the same question in the previous ācāryas'
 *                                      books (Advanced). Its filters are ids, each
 *                                      as often as wanted: by=, book=, scripture=, kind=
 * GET /api/search?q=…&stream=1&both=1  both shelves in one go: his answer comes as
 *                                      `result`, theirs as `acharyas`, each when it
 *                                      is ready. The question is read only once.
 * GET /api/search?q=…&one=1            the message is answered as one question, even
 *                                      when it holds several (search-v2/several.ts)
 * GET /api/search?warm=1               nothing is searched; the lists every search
 *                                      needs are read, so the next one starts at once
 *
 * The request boundary and nothing else: check the question, call the pipeline
 * (app/lib/search-v2/pipeline.ts), answer. There is one search; a `mode=` in an
 * old link is ignored, and only the exact word `acharyas` opens the other shelf.
 *
 * FAILURE IS NEVER AN EMPTY ANSWER. A failed search is a 503 with a code and a
 * request id, never "no passages found". A search that lost one of its parts
 * says so in `degraded` and `degradedSources`.
 *
 * WHAT IS KEPT. After the visitor has the answer, the question and the exact
 * answer go to the visit book (app/lib/42-keep-answers.ts), so that the owner can
 * review them, for 12 months; nothing about who asked goes with it. The search
 * never waits for it and works the same without it. Beside that only the library's own
 * lists are kept, for an hour: the ācāryas' books and the tags. The server log
 * holds one line of numbers per search, without the question.
 */
import { unstable_cache } from "next/cache";
import { NextRequest } from "next/server";
import { getLibraryDoor } from "@/app/lib/01-library-door";
import {
  InvalidSearchInputError,
  isSearchError,
  newRequestId,
  SearchInfrastructureError,
} from "@/app/lib/search-v2/errors";
import { readTags } from "@/app/lib/search-v2/library";
import {
  runSearchV2,
  type PipelineInput,
  type PipelineStage,
  type PipelineStageInfo,
} from "@/app/lib/search-v2/pipeline";
import { adaptToSearchResults } from "@/app/lib/search-v2/adapt";
import { loadShelf, readAcharyaShelf, runAdvancedSearch } from "@/app/lib/search-v2/advanced";
import { answerEach } from "@/app/lib/search-v2/several";
import { sharedWork } from "@/app/lib/search-v2/together";
import { loadTags } from "@/app/lib/search-v2/understand";
import { SEARCH_PROGRESS_LABELS } from "@/app/lib/24-search-progress";
import { SEARCH_STAGE_PERCENT } from "@/app/lib/25-search-stage-events";
import { readFilterChoice } from "@/app/lib/33-advanced-address";
import { answerKeeper } from "@/app/lib/42-keep-answers";
import type { SearchResults, SearchStageKey } from "@/app/lib/types/01-search";
import { NO_CHOICE, type AdvancedResults, type FilterChoice } from "@/app/lib/types/02-advanced";

/** A search takes seconds; this leaves room for a slow provider's own limits. */
export const maxDuration = 60;

/**
 * Upper bound on `q`. Without one, a single unauthenticated request could drive
 * the paid providers with an arbitrarily large question.
 */
const MAX_QUERY_CHARS = 2000;

/**
 * The payload tripwire. Vercel caps a function response at 4.5 MB; a normal
 * answer is well under 1 MB. If this ever fires, Dig Deeper is shortened, the
 * response says so, and the log holds the evidence.
 */
const MAX_PAYLOAD_BYTES = 3 * 1024 * 1024;

const byteLength = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).byteLength;

export function guardPayloadSize(result: SearchResults, requestId: string): SearchResults {
  if (byteLength(result) <= MAX_PAYLOAD_BYTES) return result;
  // Halve until it fits. The counts keep their honest values.
  let keep = result.additional.length;
  let guarded: SearchResults = result;
  do {
    keep = Math.floor(keep / 2);
    guarded = { ...result, additional: result.additional.slice(0, keep), additionalTruncated: true };
  } while (keep > 0 && byteLength(guarded) > MAX_PAYLOAD_BYTES);
  console.warn(
    JSON.stringify({
      level: "warn",
      event: "search.payload_truncated",
      requestId,
      originalAdditionalCount: result.additional.length,
      keptAdditionalCount: keep,
    }),
  );
  return guarded;
}

/** Pipeline progress hook — drives the SSE `stage` events. A stage may be
 *  reported more than once as live counts arrive; the loader shows the latest. */
type OnStage = (stage: SearchStageKey, labelOverride?: string, found?: number) => void;

const STAGE_META: Record<SearchStageKey, { pct: number; label: string }> = {
  understood: { pct: SEARCH_STAGE_PERCENT.understood, label: "Reading your question…" },
  searching: { pct: SEARCH_STAGE_PERCENT.searching, label: SEARCH_PROGRESS_LABELS.searching },
  reranking: { pct: SEARCH_STAGE_PERCENT.reranking, label: SEARCH_PROGRESS_LABELS.reranking },
  verifying: {
    pct: SEARCH_STAGE_PERCENT.verifying,
    label: "Verifying every quote against its source…",
  },
  weaving: { pct: SEARCH_STAGE_PERCENT.weaving, label: SEARCH_PROGRESS_LABELS.weaving },
};

/**
 * Bridges the pipeline's stages onto the events the waiting screen listens for.
 *
 * Terminal states emit nothing — `complete` is signalled by the `result` and
 * `done` events, and a failure by the existing `failure` event.
 */
const STAGE_TO_WIRE: Partial<Record<PipelineStage, SearchStageKey>> = {
  planning: "understood",
  retrieving: "searching",
  fusing: "searching",
  reranking: "reranking",
  selecting: "reranking",
  verifying: "verifying",
  organizing: "weaving",
};

/** Once the pipeline knows how many passages it is holding, the label says so. */
function liveLabel(stage: PipelineStage, info?: PipelineStageInfo): string | undefined {
  const n = (v: number) => v.toLocaleString("en-US");
  if (info?.found !== undefined) {
    if (stage === "fusing") return `Found ${n(info.found)} passages — weighing them…`;
    if (stage === "reranking") return `Weighing ${n(info.found)} passages against your question…`;
  }
  if (info?.kept !== undefined && stage === "organizing") {
    return `Weaving ${n(info.kept)} ${info.kept === 1 ? "passage" : "passages"}…`;
  }
  if (info?.kept !== undefined && stage === "verifying") {
    return `Verifying ${n(info.kept)} passages against their original sources…`;
  }
  return undefined;
}

function toWireStage(onStage: OnStage): (stage: PipelineStage, info?: PipelineStageInfo) => void {
  return (stage, info) => {
    const wire = STAGE_TO_WIRE[stage];
    if (wire) onStage(wire, liveLabel(stage, info), info?.found ?? info?.kept);
  };
}

/**
 * The list of the ācāryas' books takes the library about a second and changes
 * only when books are added, so the host keeps it for an hour. A failure is
 * thrown and never kept.
 */
const keptAcharyaShelf = unstable_cache(
  () => readAcharyaShelf(getLibraryDoor(), "book-list"),
  ["acharya-shelf"],
  { revalidate: 3600 },
);

/** The fixed list of tags, kept in the same way. An empty list is never kept. */
const keptTagList = unstable_cache(
  async () => {
    const tags = await readTags(getLibraryDoor(), { stage: "understanding:tags", requestId: "tag-list" });
    if (tags.length === 0) throw new SearchInfrastructureError("read_tags gave no tags", { source: "read_tags" });
    return tags;
  },
  ["tag-list"],
  { revalidate: 3600 },
);

type Shared = ReturnType<typeof sharedWork>;

/** `filters` is null for the main search, a choice (often empty) for Advanced. */
async function search(
  query: string,
  filters: FilterChoice | null,
  requestId: string,
  shared: Shared,
  onStage?: OnStage,
): Promise<string> {
  const { partIds, ...work } = shared;
  const input = {
    db: getLibraryDoor(),
    query,
    requestId,
    onStage: onStage ? toWireStage(onStage) : undefined,
    ...work,
  };
  const answer = async (one: PipelineInput): Promise<SearchResults | AdvancedResults> =>
    filters
      ? runAdvancedSearch({ ...one, choice: filters, shelfRows: keptAcharyaShelf })
      : guardPayloadSize(adaptToSearchResults(one.query, await runSearchV2(one)), one.requestId);
  return JSON.stringify(await answerEach(input, partIds, answer));
}

/** The question, the shelf and its filters. Anything else is ignored. */
export function parseSearchRequestUrl(requestUrl: string): {
  rawQuery: string | null;
  wantStream: boolean;
  /** Both shelves in one go; only with a stream, which can send two answers. */
  both: boolean;
  /** One answer to the whole message, however many questions it holds. */
  asOne: boolean;
  filters: FilterChoice | null;
} {
  const searchParams = new URL(requestUrl).searchParams;
  const wantStream = searchParams.get("stream") === "1";
  const filters = searchParams.get("shelf") === "acharyas" ? readFilterChoice(searchParams) : null;
  return {
    rawQuery: searchParams.get("q"),
    wantStream,
    both: wantStream && !filters && searchParams.get("both") === "1",
    asOne: searchParams.get("one") === "1",
    filters,
  };
}

/** The question, trimmed. Checked before any paid work. */
function checkedQuery(rawQuery: string | null, requestId: string): string {
  const query = (rawQuery ?? "").trim();
  if (!query) throw new InvalidSearchInputError("Query 'q' required", { requestId });
  if (query.length > MAX_QUERY_CHARS) {
    throw new InvalidSearchInputError(`Query exceeds ${MAX_QUERY_CHARS} characters`, { requestId });
  }
  return query;
}

/**
 * Maps a thrown pipeline failure to its wire form.
 *
 * Typed failures carry a stable code, an appropriate status (400 for bad input,
 * 503 for infrastructure and required providers) and the correlation id.
 * Everything else is an unexpected 500. No message, SQL or stack ever crosses
 * the boundary — those live in the server logs, joined by request id.
 */
export function failureResponseBody(err: unknown, requestId: string): {
  status: number;
  body: Record<string, unknown>;
} {
  if (isSearchError(err)) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "search.failed",
        requestId,
        code: err.code,
        stage: err.stage ?? null,
        source: err.source ?? null,
        databaseCode: err.databaseCode,
        transportCode: err.transportCode,
        internalCode: err.internalCode,
        attemptCount: err.attemptCount,
        totalDurationMs: err.totalDurationMs,
        sourceFailures: err.sourceFailures,
        name: err.name,
      }),
    );
    return { status: err.status, body: { ...err.toPublicJSON(), request_id: requestId } };
  }
  console.error(
    JSON.stringify({ level: "error", event: "search.unexpected_error", requestId }),
    err,
  );
  return {
    status: 500,
    body: { error: "An error occurred.", code: "internal_error", request_id: requestId },
  };
}

/**
 * Wakes the search up while a visitor is still typing: a sleeping server, the
 * way to the library and its two lists. No question, no paid provider. It may
 * fail in silence, because every search reads what it needs by itself.
 */
async function warmUp(requestId: string): Promise<Response> {
  try {
    const db = getLibraryDoor();
    await Promise.all([
      loadTags(db, requestId, keptTagList),
      loadShelf({ db, requestId, shelfRows: keptAcharyaShelf }),
    ]);
  } catch {
    // The next search will say what is wrong.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const { rawQuery, wantStream, both, asOne, filters } = parseSearchRequestUrl(request.url);
  const requestId = newRequestId();
  const askedShelf = filters ? "acharyas" : "prabhupada";
  if (rawQuery === null && new URL(request.url).searchParams.get("warm") === "1") return warmUp(requestId);
  const keeper = answerKeeper({
    headers: request.headers, requestId, rawQuery, filters,
    tags: async () => loadTags(getLibraryDoor(), requestId, keptTagList),
  });

  if (!wantStream) {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    };
    try {
      const shared = keeper.watch(sharedWork({ tagRows: keptTagList, asOne }));
      const json = await search(checkedQuery(rawQuery, requestId), filters, requestId, shared);
      keeper.answered(askedShelf, json);
      return new Response(json, { status: 200, headers });
    } catch (err) {
      const { status, body } = failureResponseBody(err, requestId);
      keeper.failed(askedShelf, status, body.code);
      return new Response(JSON.stringify(body), { status, headers });
    } finally {
      keeper.close();
    }
  }

  // ── progress events as the pipeline advances, then the full answer ──
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(chunk)); } catch { closed = true; }
      };
      const sendSerialized = (event: string, json: string) =>
        write(`event: ${event}\ndata: ${json}\n\n`);
      const send = (event: string, data: unknown) =>
        sendSerialized(event, JSON.stringify(data));
      // A comment now and then defeats proxy buffering and keeps the line open.
      const heartbeat = setInterval(() => write(`: ping\n\n`), 15000);

      // A stage is sent again when its label gains information (live counts).
      const lastLabel = new Map<SearchStageKey, string>();
      const onStage: OnStage = (stage, labelOverride, found) => {
        const meta = STAGE_META[stage];
        const label = labelOverride ?? meta.label;
        if (lastLabel.get(stage) === label) return;
        lastLabel.set(stage, label);
        send("stage", { stage, pct: meta.pct, label, ...(found !== undefined ? { found } : {}) });
      };

      // The status code is spent once streaming began, so a failure travels as
      // its own event — never as a made-up empty `result`.
      const answer = async (
        work: Promise<string>, shelf: "prabhupada" | "acharyas", event: string, failure: string,
      ): Promise<boolean> => {
        try {
          const json = await work;
          sendSerialized(event, json);
          keeper.answered(shelf, json);
          return true;
        } catch (err) {
          const { status, body } = failureResponseBody(err, requestId);
          send(failure, body);
          keeper.failed(shelf, status, body.code);
          return false;
        }
      };

      try {
        let query: string;
        try {
          query = checkedQuery(rawQuery, requestId);
        } catch (err) {
          send("failure", failureResponseBody(err, requestId).body);
          return;
        }
        const shared = keeper.watch(sharedWork({ tagRows: keptTagList, asOne }));
        const [main] = await Promise.all([
          answer(search(query, filters, requestId, shared, onStage), askedShelf, "result", "failure"),
          both
            ? answer(search(query, NO_CHOICE, requestId, shared), "acharyas", "acharyas", "acharyas_failure")
            : null,
        ]);
        // The explicit end: the client closes on it, so the browser never
        // reconnects on its own and runs the whole search again.
        if (main || both) send("done", {});
      } finally {
        clearInterval(heartbeat);
        closed = true;
        keeper.close();
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
