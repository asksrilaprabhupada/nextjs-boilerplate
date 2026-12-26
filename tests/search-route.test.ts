/** The request boundary: bad input, a library that is not there, and the event stream. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search/route";
import { GET as HEALTH } from "@/app/api/health/route";
import { forgetShelf } from "@/app/lib/search-v2/advanced";
import { forgetTags } from "@/app/lib/search-v2/understand";
import { SHELF } from "./helpers/acharyas";

// Next's cache exists only inside a running server.
vi.mock("next/cache", () => ({ unstable_cache: (read: () => unknown) => read }));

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

  it("brings both shelves in one stream, and reads the question only once", async () => {
    vi.stubEnv("VOYAGE_API_KEY", "voyage-key");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key");
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (address: string, init?: RequestInit) => {
      asked.push(`${address} ${String(init?.body ?? "")}`);
      if (address.includes("voyage")) return Response.json({ data: [{ index: 0, data: [{ embedding: Array(1024).fill(0.1) }] }] });
      if (address.includes("google")) {
        return Response.json({ candidates: [{ content: { parts: [{ text: '{"corrected_question":"soul","understanding":["soul"],"practice":[]}' }] } }] });
      }
      if (address.endsWith("/read_shelf")) return Response.json(SHELF);
      if (address.endsWith("/read_tags")) return Response.json([{ id: "soul", side: "understanding", position: 1, name: "The soul" }]);
      return Response.json([]);
    }));
    forgetShelf();
    forgetTags();
    const text = await (await get("?q=soul&stream=1&both=1")).text();
    const events = [...text.matchAll(/event: (\w+)/g)].map((m) => m[1]).filter((name) => name !== "stage");
    expect(events.slice(0, 2).sort()).toEqual(["acharyas", "result"]);
    expect(events.slice(2)).toEqual(["done"]);
    const count = (part: string) => asked.filter((call) => call.includes(part)).length;
    expect(count("voyageai")).toBe(1);
    expect(count("googleapis")).toBe(1);
    expect(count("/search_words")).toBe(2);
    expect(count("/search_tags")).toBe(2);
    expect(asked.filter((call) => call.includes('"which":"acharyas"') && call.includes("/search_")).every((call) => call.includes("only_from"))).toBe(true);
  });

  it("answers each question of one message on both shelves, and as one question when that is asked for", async () => {
    vi.stubEnv("VOYAGE_API_KEY", "voyage-key");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key");
    const asked: string[] = [];
    const questions = [{ words: "What is maya?", question: "" }, { words: "who can remove it?", question: "Who can remove maya?" }];
    vi.stubGlobal("fetch", vi.fn(async (address: string, init?: RequestInit) => {
      asked.push(`${address} ${String(init?.body ?? "")}`);
      if (address.includes("voyage")) return Response.json({ data: [{ index: 0, data: [{ embedding: Array(1024).fill(0.1) }] }] });
      if (address.includes("google")) {
        const text = JSON.stringify({ questions, one_subject: false, corrected_question: "", understanding: [], practice: [] });
        return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
      }
      if (address.endsWith("/read_shelf")) return Response.json(SHELF);
      return Response.json([]);
    }));
    forgetShelf();
    const message = encodeURIComponent("What is maya? And who can remove it?");
    const text = await (await get(`?q=${message}&stream=1&both=1`)).text();
    const his = JSON.parse(/event: result\ndata: (.*)/.exec(text)![1]);
    const theirs = JSON.parse(/event: acharyas\ndata: (.*)/.exec(text)![1]);
    for (const answer of [his, theirs]) {
      expect(answer.query).toBe("What is maya? And who can remove it?");
      expect(answer.several.map((one: { words: string }) => one.words)).toEqual(["What is maya?", "who can remove it?"]);
      expect(answer.several[1].answer.query).toBe("Who can remove maya?");
    }
    // One record of the visit book holds both shelves of one question.
    expect(his.several.map((one: { requestId: string }) => one.requestId)).toEqual(theirs.several.map((one: { requestId: string }) => one.requestId));
    // Once to find the questions; then the message and each question are read once, for both shelves.
    const models = asked.filter((call) => call.includes("googleapis")).map((call) => /models\/([^:]+)/.exec(call)![1]);
    expect(models.sort()).toEqual(["gemini-2.5-flash-lite", ...Array(3).fill("gemini-3.1-flash-lite")]);
    expect(asked.filter((call) => call.includes("voyageai"))).toHaveLength(3);

    asked.length = 0;
    const one = await (await get(`?q=${message}&one=1`)).json();
    expect(one).not.toHaveProperty("several");
    expect(asked.some((call) => call.includes("gemini-2.5"))).toBe(false);
  });

  it("lets one shelf fail without the other, in the same stream", async () => {
    vi.stubGlobal("fetch", vi.fn(async (address: string) =>
      address.endsWith("/read_shelf") ? new Response(JSON.stringify({ code: "57014" }), { status: 503 }) : Response.json([])));
    forgetShelf();
    const text = await (await get("?q=soul&stream=1&both=1")).text();
    expect(text).toContain("event: result");
    expect(text).toContain("event: acharyas_failure");
    expect(text).toMatch(/event: done\ndata: \{\}\n\n$/);
  });

  it("wakes up without a question and without a paid provider, and never fails aloud", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (address: string) => { asked.push(address); return new Response("", { status: 500 }); }));
    forgetShelf();
    forgetTags();
    const response = await get("?warm=1");
    expect(response.status).toBe(204);
    expect(asked.map((address) => address.split("/").pop()).sort()).toEqual(["read_shelf", "read_tags"]);
  });
});

describe("/api/search?shelf=acharyas", () => {
  /** Answers every function with nothing but the list of books, and remembers the calls. */
  function library(shelf: unknown[] = SHELF) {
    const calls: { fn: string; args: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const fn = String(url).split("/").pop()!;
      calls.push({ fn, args: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(fn === "read_shelf" ? shelf : []));
    }));
    return calls;
  }
  beforeEach(() => forgetShelf());

  it("searches the other shelf with the chosen filters", async () => {
    const calls = library();
    const body = await (await get("?q=mind&shelf=acharyas&by=jiva-gosvami&by=x|y")).json();
    expect(body.chosen.by).toEqual(["jiva-gosvami"]);
    expect(body.filters.by.length).toBeGreaterThan(3);
    const words = calls.find((c) => c.fn === "search_words")!;
    expect(words.args).toMatchObject({ which: "acharyas", only_from: ["brs|commentary|Jīva Gosvāmī"] });
  });

  it.each(["?q=mind", "?q=mind&shelf=Acharyas", "?q=mind&by=jiva-gosvami"])(
    "never opens it by accident: %s", async (query) => {
      const calls = library();
      await get(query);
      expect(calls.map((c) => c.fn)).not.toContain("read_shelf");
      for (const call of calls.filter((c) => c.fn.startsWith("search_"))) {
        expect(call.args.which).toBe("prabhupada");
        expect(call.args).not.toHaveProperty("only_from");
      }
    });

  it("answers 503 when the list of books is empty, never an empty page", async () => {
    library([]);
    expect((await get("?q=mind&shelf=acharyas")).status).toBe(503);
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
