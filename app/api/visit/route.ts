/**
 * route.ts — A page tells what happened: opened, seen, read, copied
 *
 * POST /api/visit   body: { page, from } or { id, shelf, act, nr }   → 204
 *
 * The other end of app/lib/41-tell.ts. Everything is checked field by field and
 * handed to the visit book after the reply (app/lib/40-visits.ts). The reply is
 * always the same, whether something is kept or not: a page never waits for it
 * and never shows an error because of it. No question and no answer passes here;
 * those are kept where the search is made (app/api/search/route.ts).
 */
import { NextRequest } from "next/server";
import { afterResponse, readTold, save, visitorOf } from "@/app/lib/40-visits";

const MOST_CHARACTERS = 2_000;

export async function POST(request: NextRequest) {
  const visitor = visitorOf(request.headers);
  if (visitor && Number(request.headers.get("content-length") ?? 0) <= MOST_CHARACTERS) {
    const body = await request.text();
    const record = body.length <= MOST_CHARACTERS ? readTold(body) : null;
    if (record) afterResponse(() => save(visitor, record));
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
