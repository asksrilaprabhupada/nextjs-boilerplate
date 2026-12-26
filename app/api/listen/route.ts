/**
 * route.ts — A spoken question, written down
 *
 * GET  /api/listen   → { ready } — is our own listener there? The page asks when
 *                    somebody begins to speak, so that everything is awake when
 *                    the recording comes. It decides nothing, so never cached.
 * POST /api/listen   body: the recording → { text }, and silent: true when the
 *                    recording holds no sound at all
 *                    503 = busy, worth asking again; 502 = not there
 *
 * The listener (server/listen) stands behind the same door and key as the
 * library: <LIBRARY_API_URL>/listen. The recording passes through and is kept
 * nowhere, neither here nor there, and what was said is never logged.
 *
 * Only this website's own pages may use it, and only for something short.
 */
import { NextRequest, NextResponse } from "next/server";
import { librarySettings } from "@/app/lib/01-library-door";
import { MAX_RECORDING_BYTES } from "@/app/lib/32-voice-question";

export const maxDuration = 30;

const LISTEN_TIMEOUT_MS = 25_000;
const READY_TIMEOUT_MS = 3_000;
const NO_STORE = { "Cache-Control": "no-store" };

const refuse = (status: number, code: string) =>
  NextResponse.json({ error: code }, { status, headers: NO_STORE });

export async function GET() {
  const door = librarySettings();
  let ready = false;
  if (door) {
    try {
      const reply = await fetch(`${door.url}/listen/health`, {
        headers: { Authorization: `Bearer ${door.key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(READY_TIMEOUT_MS),
      });
      ready = reply.ok && (await reply.json()).ok === true;
    } catch {
      ready = false;
    }
  }
  return NextResponse.json({ ready }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return refuse(403, "other_site");
  const type = request.headers.get("content-type") ?? "";
  if (!/^audio\/[\w.+-]+/i.test(type)) return refuse(415, "not_audio");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_RECORDING_BYTES) return refuse(413, "too_long");

  const door = librarySettings();
  if (!door) return refuse(502, "no_listener");
  const recording = await request.arrayBuffer();
  if (recording.byteLength === 0) return refuse(400, "empty");
  if (recording.byteLength > MAX_RECORDING_BYTES) return refuse(413, "too_long");

  try {
    const reply = await fetch(`${door.url}/listen`, {
      method: "POST",
      headers: { Authorization: `Bearer ${door.key}`, "Content-Type": type },
      body: recording,
      cache: "no-store",
      signal: AbortSignal.timeout(LISTEN_TIMEOUT_MS),
    });
    if (!reply.ok) {
      console.error(JSON.stringify({ level: "error", event: "listen.failed", status: reply.status }));
      if (reply.status === 400) return refuse(400, "unreadable");
      return reply.status === 503 || reply.status === 429 ? refuse(503, "busy") : refuse(502, "listener_down");
    }
    const body = (await reply.json()) as { text?: unknown; silent?: unknown };
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
    return NextResponse.json(body.silent === true ? { text, silent: true } : { text }, { headers: NO_STORE });
  } catch (error) {
    console.error(JSON.stringify({
      level: "error",
      event: "listen.failed",
      code: error instanceof Error ? error.name : "unknown",
    }));
    return refuse(502, "listener_down");
  }
}
