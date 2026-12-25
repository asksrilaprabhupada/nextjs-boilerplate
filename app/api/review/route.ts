/**
 * route.ts — The one address of the owner's review page
 *
 * POST /api/review   body: { ask: "overview" | "questions" | …, … }
 *
 * Passes the question on to the visit book on our own server (server/visits)
 * and its reply back. The password is checked THERE, never here, and only its
 * hash is kept there. After signing in, the browser holds a token in a cookie no
 * script can read and no other website can use; without a valid one the visit
 * book refuses every reading. Nothing is cached and nothing is logged.
 */
import { NextRequest, NextResponse } from "next/server";
import { librarySettings } from "@/app/lib/01-library-door";
import { REVIEW_COOKIE } from "@/app/lib/41-tell";
import { REVIEW_ASKS, type ReviewTrouble } from "@/app/lib/43-review";

export const maxDuration = 30;

const TIMEOUT_MS = 25_000;
const MOST_CHARACTERS = 20_000;
/** The visit book forgets a device that was away for 90 days; the cookie may live as long as browsers allow. */
const COOKIE_SECONDS = 400 * 24 * 60 * 60;
const NO_STORE = { "Cache-Control": "private, no-store" };
const EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const refuse = (status: number, code: ReviewTrouble) => NextResponse.json({ code }, { status, headers: NO_STORE });

function withCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(REVIEW_COOKIE, token, {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: token ? COOKIE_SECONDS : 0,
  });
  return response;
}

/** Only this website's own page may ask. */
function fromHere(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  try {
    return origin !== null && new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!fromHere(request)) return refuse(403, "unknown");
  const text = await request.text();
  let question: Record<string, unknown> | null = null;
  try {
    question = text.length <= MOST_CHARACTERS ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch { /* not ours */ }
  const ask = REVIEW_ASKS.find((name) => name === question?.ask);
  if (!question || !ask) return refuse(400, "unknown");

  const door = librarySettings();
  if (!door) return refuse(503, "not_there");
  let reply: Response;
  try {
    reply = await fetch(`${door.url}/visits/${ask}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${door.key}`,
        "Content-Type": "application/json",
        "X-Review": request.cookies.get(REVIEW_COOKIE)?.value ?? "",
      },
      body: JSON.stringify({ ...question, ask: undefined }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return refuse(503, "not_there");
  }

  if (!reply.ok) {
    const { code } = (await reply.json().catch(() => ({}))) as { code?: string };
    if (reply.status === 403 && code === "signed_out") return withCookie(refuse(401, "signed_out"), "");
    if (reply.status === 403 && code === "password") return refuse(403, "password");
    if (reply.status === 429) return refuse(429, "wait");
    console.warn(JSON.stringify({ level: "warn", event: "review.failed", ask, status: reply.status, code: code ?? null }));
    return refuse(503, reply.status === 400 ? "unknown" : "not_there");
  }

  if (ask === "sign-in") {
    const { token } = (await reply.json()) as { token: string };
    return withCookie(NextResponse.json({}, { headers: NO_STORE }), token);
  }
  if (ask === "sign-out") return withCookie(NextResponse.json({}, { headers: NO_STORE }), "");
  if (ask === "download") {
    return new NextResponse(reply.body, {
      headers: { ...NO_STORE, "Content-Type": EXCEL, "Content-Disposition": 'attachment; filename="questions-and-answers.xlsx"' },
    });
  }
  return new NextResponse(reply.body, { headers: { ...NO_STORE, "Content-Type": "application/json; charset=utf-8" } });
}
