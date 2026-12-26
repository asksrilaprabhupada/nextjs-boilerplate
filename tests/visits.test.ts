/** What is kept (a count, the questions, the exact answers), what is never kept, and that the search does not depend on it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search/route";
import { POST as VISIT } from "@/app/api/visit/route";
import { forgetNotThere, mayKeep, save, type VisitRecord } from "@/app/lib/40-visits";
import { isArrival, type Arrival } from "@/app/lib/41-tell";
import { filterNames } from "@/app/lib/42-keep-answers";
import { forgetShelf } from "@/app/lib/search-v2/advanced";
import { forgetTags } from "@/app/lib/search-v2/understand";
import { NO_CHOICE, type AdvancedFilters } from "@/app/lib/types/02-advanced";
import { SHELF } from "./helpers/acharyas";
import { piece } from "./helpers/library";

vi.mock("next/cache", () => ({ unstable_cache: (read: () => unknown) => read }));

const PHONE = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
const browser = (over: Record<string, string> = {}) =>
  new Headers({ "user-agent": PHONE, "x-forwarded-for": "192.0.2.7, 10.0.0.1", "x-vercel-ip-country": "DE", "sec-fetch-site": "same-origin", ...over });

type Sent = { address: string; record: Record<string, unknown> };
/** A made-up server: the library answers from the table, the visit book writes down what it gets. */
function server(
  library: Record<string, unknown>,
  visits: () => Promise<Response> = async () => Response.json({}),
  understood: object = { corrected_question: "the soul", understanding: ["soul"], practice: [] },
): Sent[] {
  const kept: Sent[] = [];
  vi.stubGlobal("fetch", vi.fn(async (address: string, init?: RequestInit) => {
    if (address.includes("/visits/")) {
      kept.push({ address, record: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return visits();
    }
    if (address.includes("google")) {
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(understood) }] } }] });
    }
    if (address.includes("voyage")) return Response.json({ data: [{ index: 0, data: [{ embedding: Array(1024).fill(0.1) }] }] });
    const name = address.split("/").pop() ?? "";
    return name in library ? Response.json(library[name]) : Response.json({ code: "57014" }, { status: 503 });
  }));
  return kept;
}
const PIECE = piece();
const LIBRARY = {
  search_words: [{ question: 1, id: PIECE.id, points: 1 }], search_meaning: [], search_tags: [], read_pieces: [PIECE], read_shelf: SHELF,
  read_tags: [{ id: "soul", side: "understanding", position: 1, name: "The soul" }], find_verse: [], find_commentaries: [],
};
const search = (query: string, headers = browser()) => GET(new NextRequest(`http://localhost/api/search${query}`, { headers }));
const eventData = (stream: string, name: string) => JSON.parse(stream.split(`event: ${name}\ndata: `)[1].split("\n")[0]) as Record<string, unknown>;

beforeEach(() => {
  vi.stubEnv("LIBRARY_API_URL", "https://library.example/door");
  vi.stubEnv("LIBRARY_API_KEY", "secret-key");
  vi.stubEnv("VOYAGE_API_KEY", "voyage-key");
  vi.stubEnv("GEMINI_API_KEY", "gemini-key");
  vi.stubEnv("COHERE_API_KEY", "");
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  forgetNotThere();
  forgetShelf();
  forgetTags();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("whether anything may be kept", () => {
  it.each([
    ["an ordinary visitor", {}],
    ["a browser that says do not track, because nobody is followed here", { dnt: "1" }],
    ["a browser with global privacy control", { "sec-gpc": "1" }],
    ["the owner, signed in to /review", { cookie: "asp-review=token" }],
    ["an old browser that does not say where it asks from", { "sec-fetch-site": "" }],
  ])("keeps: %s", (_who, headers) => {
    expect(mayKeep(browser(headers))).toBe(true);
  });

  it.each([
    ["switched off on /privacy", { cookie: "x=1; asp-private=1" }],
    ["switched off by the owner too", { cookie: "asp-review=token; asp-private=1" }],
    ["another website", { "sec-fetch-site": "cross-site" }],
    ["a robot", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }],
    ["a script", { "user-agent": "node" }],
    ["no browser at all", { "user-agent": "" }],
  ])("keeps nothing: %s", (_why, headers) => {
    expect(mayKeep(browser(headers))).toBe(false);
  });

});

describe("the question and its exact answers", () => {
  it("keeps both answers word for word as they were sent, with what the question was understood to be", async () => {
    const kept = server(LIBRARY);
    const stream = await (await search("?q=teh%20soul&stream=1&both=1")).text();
    await vi.waitFor(() => expect(kept).toHaveLength(2));
    const his = kept.find(({ record }) => record.shelf === "prabhupada")!;
    const theirs = kept.find(({ record }) => record.shelf === "acharyas")!;
    expect(his.address).toBe("https://library.example/door/visits/save");
    expect(his.record.answer).toEqual(eventData(stream, "result"));
    expect((his.record.answer as { passages: unknown[] }).passages).toHaveLength(1);
    expect(theirs.record.answer).toEqual(eventData(stream, "acharyas"));
    expect(his.record).toMatchObject({
      what: "answer", id: eventData(stream, "result").requestId, words: "teh soul", corrected: "the soul",
      topics: [{ name: "The soul", side: "understanding" }], filters: null, state: "ok", code: null,
    });
  });

  it("says nothing about who asked", async () => {
    const kept = server(LIBRARY);
    await (await search("?q=the%20soul&stream=1&both=1", browser({ cookie: "asp-review=token", referer: "https://www.example.org/x" }))).text();
    await vi.waitFor(() => expect(kept).toHaveLength(2));
    for (const { record } of kept) {
      // Whoever adds a field here also changes /privacy.
      expect(Object.keys(record).sort()).toEqual(["answer", "code", "corrected", "filters", "id", "ms", "shelf", "state", "topics", "what", "words"]);
      expect(JSON.stringify(record)).not.toMatch(/192\.0|10\.0\.0|Android|Mozilla|token|example\.org|"DE"/);
    }
  });

  it("keeps the questions of one message one by one, and nothing that says they came together", async () => {
    const kept = server(LIBRARY, undefined, {
      questions: [
        { words: "What is the soul?", question: "" },
        { words: "How do I find it?", question: "How do I find the soul?" },
      ],
      one_subject: false, corrected_question: "", understanding: ["soul"], practice: [],
    });
    const message = "What is the soul? How do I find it?";
    const stream = await (await search(`?q=${encodeURIComponent(message)}&stream=1&both=1`)).text();
    await vi.waitFor(() => expect(kept).toHaveLength(4));
    const { several } = eventData(stream, "result") as { several: { requestId: string; answer: object }[] };
    const his = kept.map(({ record }) => record).filter((record) => record.shelf === "prabhupada");
    expect(his).toMatchObject([
      { id: several[0].requestId, words: "What is the soul?", corrected: null, topics: [{ name: "The soul", side: "understanding" }], state: "ok" },
      { id: several[1].requestId, words: "How do I find it?", corrected: "How do I find the soul?", topics: [{ name: "The soul", side: "understanding" }], state: "ok" },
    ]);
    expect(his.map((record) => record.answer)).toEqual(several.map((one) => one.answer));
    // Both shelves of one question belong to one entry; two questions share nothing.
    expect(new Set(kept.map(({ record }) => record.id)).size).toBe(2);
    expect(JSON.stringify(kept)).not.toContain(message);
  });

  it("marks an answer in which a step was missing", async () => {
    const { search_tags: _topicSearch, ...rest } = LIBRARY;
    const kept = server(rest);
    await (await search("?q=soul&stream=1")).text();
    await vi.waitFor(() => expect(kept).toHaveLength(1));
    expect(kept[0].record).toMatchObject({ shelf: "prabhupada", state: "missing", answer: { degraded: true } });
  });

  it("keeps a failed search with its code, and the plain request too", async () => {
    const kept = server({});
    expect((await search("?q=soul")).status).toBe(503);
    await vi.waitFor(() => expect(kept).toHaveLength(1));
    expect(kept[0].record).toMatchObject({ words: "soul", state: "failed", code: "search_infrastructure_error", answer: null });
  });

  it("marks a search in the ācāryas' books alone, with its filters by name", async () => {
    const kept = server(LIBRARY);
    await (await search("?q=soul&shelf=acharyas&stream=1")).text();
    await vi.waitFor(() => expect(kept).toHaveLength(1));
    expect(kept[0].record).toMatchObject({ shelf: "acharyas", filters: {} });
    const options = { by: [{ id: "jiva", name: "Śrīla Jīva Gosvāmī" }], book: [], scripture: [], kind: [] } as unknown as AdvancedFilters;
    expect(filterNames({ ...NO_CHOICE, by: ["jiva", "unknown"] }, options)).toEqual({ by: ["Śrīla Jīva Gosvāmī", "unknown"] });
  });

  it("asks nothing of the visit book for a refused question, a wake-up call or somebody who said no", async () => {
    const kept = server(LIBRARY);
    await search(`?q=${"a".repeat(2001)}`);
    await search("?warm=1");
    await (await search("?q=soul&stream=1", browser({ cookie: "asp-private=1" }))).text();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(kept).toEqual([]);
  });

  it("gives the same answer when the visit book is broken, slow or away", async () => {
    server(LIBRARY, async () => { throw new TypeError("fetch failed"); });
    expect(await (await search("?q=soul&stream=1")).text()).toContain("event: result");
    server(LIBRARY, () => new Promise(() => undefined));
    expect(await (await search("?q=soul&stream=1")).text()).toContain("event: done");
  });
});

describe("handing a record over", () => {
  const answer: VisitRecord = { what: "answer", id: "a-question", shelf: "prabhupada", words: "soul", corrected: null, topics: [], filters: null, state: "ok", code: null, ms: 1, answer: null };

  it("tries an answer twice when the server stumbles, a visit once, and logs no question and no address", async () => {
    const kept = server({}, async () => new Response("", { status: 503 }));
    await save(answer);
    expect(kept).toHaveLength(2);
    await save({ what: "visit" });
    expect(kept).toHaveLength(3);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).toContain("HTTP503");
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(/soul|library\.example/);
  });

  it("leaves the server in peace while the visit book is not there", async () => {
    const kept = server({}, async () => new Response("", { status: 404 }));
    await save(answer);
    await save(answer);
    expect(kept).toHaveLength(1);
  });

  it("replaces what a database cannot store, and nothing else", async () => {
    const kept = server({});
    await save({ ...answer, words: "a\u0000b\ud800c ṛṣṇa 🙏" });
    expect(kept[0].record.words).toBe("a\ufffdb\ufffdc ṛṣṇa 🙏");
  });
});

describe("counting visits", () => {
  it("adds one and hands over nothing else; the reply is always 204", async () => {
    const kept = server({});
    const open = (headers = browser()) => VISIT(new NextRequest("http://localhost/api/visit", { method: "POST", body: '{"who":"me"}', headers }));
    expect((await open()).status).toBe(204);
    expect((await open(browser({ "sec-fetch-site": "cross-site" }))).status).toBe(204);
    expect((await open(browser({ cookie: "asp-private=1" }))).status).toBe(204);
    await vi.waitFor(() => expect(kept).toHaveLength(1));
    expect(kept[0].record).toEqual({ what: "visit" });
  });

  const arrival: Arrival = { referrer: "", host: "ask.example", path: "/", how: "navigate", wokenUp: false };
  it.each<[string, Partial<Arrival>, boolean]>([
    ["typed the address", {}, true],
    ["came from a search engine to a verse", { referrer: "https://www.google.com/", path: "/verse/bg/2/13" }, true],
    ["a step from one page to another", { referrer: "https://ask.example/search?q=soul", path: "/verse/bg/2/13" }, false],
    ["a reload", { how: "reload" }, false],
    ["the Back button", { how: "back_forward", referrer: "https://www.google.com/" }, false],
    ["a phone that had put the tab to sleep", { wokenUp: true }, false],
    ["the owner's own page", { path: "/review" }, false],
  ])("%s", (_what, over, counts) => {
    expect(isArrival({ ...arrival, ...over })).toBe(counts);
  });
});
