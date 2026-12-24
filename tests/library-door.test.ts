/** The way into the library: what is sent, and what every kind of failure becomes. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLibraryDoor, getLibraryDoor, hasLibrarySettings } from "@/app/lib/01-library-door";
import { SearchInfrastructureError } from "@/app/lib/search-v2/errors";
import { rpcOrThrow } from "@/app/lib/search-v2/rpc";

const SETTINGS = { url: "https://library.example", key: "secret-key" };
const CTX = { stage: "test", requestId: "r1" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ask = (reply: () => Response | Promise<Response>, timeoutMs = 1000) => {
  const send = vi.fn(async (..._: Parameters<typeof fetch>) => reply());
  const db = createLibraryDoor(SETTINGS, send as unknown as typeof fetch, timeoutMs);
  return { send, rows: rpcOrThrow<unknown[]>(db, "search_words", { questions: ["soul"] }, CTX) };
};

afterEach(() => vi.unstubAllEnvs());

describe("a call to the library", () => {
  it("posts named arguments to the function's address with the key in the header", async () => {
    const { send, rows } = ask(() => json([{ id: "bg/2/13" }]));
    expect(await rows).toEqual([{ id: "bg/2/13" }]);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://library.example/search_words");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer secret-key");
    expect(JSON.parse(String(init?.body))).toEqual({ questions: ["soul"] });
  });

  it("returns a genuine empty answer as an empty list", async () => {
    expect(await ask(() => json([])).rows).toEqual([]);
  });

  it.each([
    ["a wrong key", () => json({ code: "key" }, 401), "key"],
    ["a missing function", () => json({ code: "function" }, 404), "function"],
    ["a database error", () => json({ code: "57014" }, 503), "57014"],
    ["too many requests, answered without JSON", () => new Response("slow down", { status: 429 }), "HTTP429"],
    ["a stopped service", () => new Response("<html>", { status: 502 }), "HTTP502"],
    ["an answer that is not a list", () => json({ rows: [] }), "BADBODY"],
    ["an unreadable answer", () => new Response("not json"), "BADBODY"],
  ])("never reads %s as 'nothing found'", async (_name, reply, code) => {
    const { send, rows } = ask(reply);
    const error = await rows.then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(SearchInfrastructureError);
    expect((error as SearchInfrastructureError).databaseCode).toBe(code);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("tries a broken connection once more, and only that", async () => {
    let tries = 0;
    const { send, rows } = ask(() => {
      tries += 1;
      if (tries === 1) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
      return json([{ id: "a" }]);
    });
    expect(await rows).toEqual([{ id: "a" }]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("keeps the key and the address out of errors", async () => {
    const { rows } = ask(() => json({ code: "42501", message: "secret-key at library.example" }, 503));
    const error = await rows.then(() => null, (e: unknown) => e) as SearchInfrastructureError;
    expect(JSON.stringify(error.toPublicJSON())).not.toMatch(/secret-key|library\.example|42501/);
    expect(error.message).not.toMatch(/secret-key|library\.example/);
  });
});

describe("the settings", () => {
  it.each([
    ["", ""],
    ["https://library.example", ""],
    ["", "key"],
    ["http://library.example", "key"],
    ["not an address", "key"],
  ])("refuses address %j with key %j", (url, key) => {
    vi.stubEnv("LIBRARY_API_URL", url);
    vi.stubEnv("LIBRARY_API_KEY", key);
    expect(hasLibrarySettings()).toBe(false);
    expect(() => getLibraryDoor()).toThrow(SearchInfrastructureError);
  });

  it("accepts an encrypted address, and a plain one only on this computer", () => {
    vi.stubEnv("LIBRARY_API_KEY", "key");
    vi.stubEnv("LIBRARY_API_URL", "https://library.example/");
    expect(hasLibrarySettings()).toBe(true);
    vi.stubEnv("LIBRARY_API_URL", "http://localhost:3000/rpc");
    expect(hasLibrarySettings()).toBe(true);
  });
});
