/**
 * 01-library-door.ts — The website's one way into the library database.
 *
 * The database (PostgreSQL, on our own server) listens to nobody but itself.
 * In front of it stands a small read-only service: the website sends
 *
 *   POST <LIBRARY_API_URL>/<function>   Authorization: Bearer <LIBRARY_API_KEY>
 *
 * with named arguments as JSON and gets rows back as JSON. The login behind it
 * may run the functions in `database/website-functions.sql` and nothing else:
 * it cannot read a table directly and cannot write at all.
 *
 * Both settings live on the server only. They are never `NEXT_PUBLIC_`, never
 * logged, and never part of an error. A missing setting raises a typed
 * infrastructure error at request time, so a misconfigured deployment answers
 * 503 and never "no passages found". Creation is lazy so that builds without
 * runtime settings succeed.
 */
import { SearchInfrastructureError } from "@/app/lib/search-v2/errors";
import {
  DefiniteTransportError,
  transientTransportCodeFromFetchRejection,
  type RpcCapableClient,
  type RpcResult,
} from "@/app/lib/search-v2/rpc";

/** The database gives up after 10 s; waiting a little longer sees its answer. */
export const DOOR_TIMEOUT_MS = 12_000;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

interface DoorSettings {
  url: string;
  key: string;
}

/** The address and key of our own server, or null. Server code only. */
export function librarySettings(): DoorSettings | null {
  const url = (process.env.LIBRARY_API_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.LIBRARY_API_KEY || "").trim();
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    // The key travels with every request, so only an encrypted address will do.
    if (parsed.protocol !== "https:" && !LOCAL_HOSTS.has(parsed.hostname)) return null;
  } catch {
    return null;
  }
  return { url, key };
}

/** True when the settings needed to reach the library are present and usable. */
export function hasLibrarySettings(): boolean {
  return librarySettings() !== null;
}

/** A safe, short code from an error body, or null. Never the message. */
function safeCode(body: unknown): string | null {
  const code = body && typeof body === "object" ? (body as { code?: unknown }).code : null;
  return typeof code === "string" && /^[0-9A-Za-z]{3,10}$/.test(code) ? code : null;
}

/** Builds a client for the given settings. Exported so tests can point it anywhere. */
export function createLibraryDoor(
  settings: DoorSettings,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DOOR_TIMEOUT_MS,
): RpcCapableClient {
  const call = async (fn: string, args: Record<string, unknown>): Promise<RpcResult> => {
    let response: Response;
    try {
      response = await fetchImpl(`${settings.url}/${encodeURIComponent(fn)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.key}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(args),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      // Rejected before a response existed. Only a definite network failure is
      // branded, because only that may be tried a second time.
      const code = transientTransportCodeFromFetchRejection(cause);
      if (code) throw new DefiniteTransportError(code, cause);
      throw cause;
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (cause) {
      if (cause instanceof Error && cause.name === "TimeoutError") throw cause;
      return { data: null, error: { code: response.ok ? "BADBODY" : `HTTP${response.status}` } };
    }
    if (!response.ok) {
      return { data: null, error: { code: safeCode(body) ?? `HTTP${response.status}` } };
    }
    // Every function returns a table. Anything else is not an answer, and it
    // must not be read as "zero rows".
    if (!Array.isArray(body)) return { data: null, error: { code: "BADBODY" } };
    return { data: body, error: null };
  };
  return { rpc: (fn, args = {}) => call(fn, args) };
}

/**
 * The library, ready to be asked.
 *
 * @throws SearchInfrastructureError when the address or key is missing.
 */
export function getLibraryDoor(): RpcCapableClient {
  const settings = librarySettings();
  if (!settings) {
    throw new SearchInfrastructureError(
      "Library settings missing or unusable (LIBRARY_API_URL, LIBRARY_API_KEY)",
      { stage: "config", source: "library", attemptCount: 0 },
    );
  }
  return createLibraryDoor(settings);
}
