/**
 * route.ts — Can this deployment actually serve a search?
 *
 * GET /api/health
 *
 * Asks the library for its own counts: a wrong address, a wrong key, a missing
 * function or an empty table all show up here, before a visitor meets them.
 * The public body says only available or not, and a request id. The reason goes
 * to the server log under that id: a health check must not hand strangers a map
 * of the database.
 *
 * Calls no paid provider.
 */
import { NextResponse } from "next/server";
import { getLibraryDoor } from "@/app/lib/01-library-door";
import { isSearchError, newRequestId } from "@/app/lib/search-v2/errors";
import { libraryHealth } from "@/app/lib/search-v2/library";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = newRequestId();
  let problem: Record<string, unknown> | null = null;
  try {
    const health = await libraryHealth(getLibraryDoor(), { requestId, stage: "health", source: "library" });
    // Without pieces there is nothing to find; without words the word search
    // cannot read a question. A missing tag list only weakens the search.
    if (!health || !(health.pieces_prabhupada > 0) || !(health.words > 0)) {
      problem = { reason: "library_empty", ...health };
    } else if (!(health.tags > 0)) {
      console.warn(JSON.stringify({ level: "warn", event: "health.no_tags", requestId }));
    }
  } catch (err) {
    problem = isSearchError(err)
      ? { reason: err.code, stage: err.stage ?? null, databaseCode: err.databaseCode, transportCode: err.transportCode }
      : { reason: err instanceof Error ? err.name : "unknown" };
  }
  if (problem) {
    console.error(JSON.stringify({ level: "error", event: "health.unavailable", requestId, ...problem }));
  }
  return NextResponse.json(
    {
      status: problem ? "degraded" : "healthy",
      search: problem ? "unavailable" : "available",
      request_id: requestId,
    },
    { status: problem ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
