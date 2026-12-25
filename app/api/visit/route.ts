/**
 * route.ts — The website was opened: one more visit today
 *
 * POST /api/visit   no body   → 204, always
 *
 * The other end of app/lib/41-tell.ts. The page sends nothing about anybody, and
 * nothing of the request is passed on; the visit book only adds one to the number
 * of the day, after the reply (app/lib/40-visits.ts).
 */
import { NextRequest } from "next/server";
import { afterResponse, mayKeep, save } from "@/app/lib/40-visits";

export async function POST(request: NextRequest) {
  if (mayKeep(request.headers)) afterResponse(() => save({ what: "visit" }));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
