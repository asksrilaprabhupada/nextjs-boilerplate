/** The request boundary: bad input, a library that is not there, and the event stream. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search/route";
import { GET as HEALTH } from "@/app/api/health/route";

const get = (query: string) => GET(new NextRequest(`http://localhost/api/search${query}`));

beforeEach(() => {
  vi.stubEnv("LIBRARY_API_URL", "https://library.example");
  vi.stubEnv("LIBRARY_API_KEY", "secret-key");
  for (const name of ["GEMINI_API_KEY", "VOYAGE_API_KEY", "COHERE_API_KEY"]) vi.stubEnv(name, "");
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/api/search", () => {
  it.each(["", "?q=", "?q=%20%20", `?q=${"a".repeat(2001)}`])("refuses %.20s before any work", async (query) => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const response = await get(query);
    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 503 with a request id when the library is not set up, and explains nothing", async () => {
    vi.stubEnv("LIBRARY_API_KEY", "");
    const response = await get("?q=soul");
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.code).toBe("search_infrastructure_error");
    expect(body.request_id).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/LIBRARY|key/i);
  });

  it("streams a failure as its own event, never as an empty result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "57014" }), { status: 503 })));
    const text = await (await get("?q=soul&stream=1")).text();
    expect(text).toContain("event: stage");
    expect(text).toContain("event: failure");
    expect(text).not.toMatch(/event: (result|done)/);
  });

  it("streams stages, the result, and an explicit end", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
    const text = await (await get("?q=soul&stream=1&mode=old")).text();
    expect([...text.matchAll(/event: (\w+)/g)].map((m) => m[1]).slice(-2)).toEqual(["result", "done"]);
    expect(text).toContain('"totalResults":0');
  });
});

describe("/api/health", () => {
  const counts = { pieces_prabhupada: 10, pieces_acharyas: 5, without_vector: 0, tags: 7, words: 20 };

  it.each([
    ["the library answers", () => new Response(JSON.stringify([counts])), 200],
    ["the library is empty", () => new Response(JSON.stringify([{ ...counts, pieces_prabhupada: 0 }])), 503],
    ["the key is wrong", () => new Response('{"code":"key"}', { status: 401 }), 503],
  ])("when %s", async (_name, reply, status) => {
    vi.stubGlobal("fetch", vi.fn(async () => reply()));
    const response = await HEALTH();
    expect(response.status).toBe(status);
    expect(Object.keys(await response.json()).sort()).toEqual(["request_id", "search", "status"]);
  });
});
