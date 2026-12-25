/** What is kept of a visit, what is never kept, and that the search does not depend on it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search/route";
import { POST as VISIT } from "@/app/api/visit/route";
import { deviceName, forgetNotThere, readTold, save, visitorOf, type Visitor } from "@/app/lib/40-visits";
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
const VISITOR: Visitor = { who: "192.0.2.7|x", country: "DE", device: "Phone · Android", own: false };

type Sent = { address: string; record: Record<string, unknown> };
/** A made-up server: the library answers from the table, the visit book writes down what it gets. */
function server(library: Record<string, unknown>, visits: () => Promise<Response> = async () => Response.json({})): Sent[] {
  const kept: Sent[] = [];
  vi.stubGlobal("fetch", vi.fn(async (address: string, init?: RequestInit) => {
    if (address.includes("/visits/")) {
      kept.push({ address, record: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return visits();
    }
    if (address.includes("google")) {
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"corrected_question":"the soul","understanding":["soul"],"practice":[]}' }] } }] });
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

describe("who is there", () => {
  it("knows the country, the kind of device and a mark for our own server, nothing else", () => {
    expect(visitorOf(browser())).toEqual({ who: `192.0.2.7|${PHONE}`, country: "DE", device: "Phone · Android", own: false });
    expect(visitorOf(browser({ "x-vercel-ip-country": "somewhere" }))?.country).toBeNull();
    expect(visitorOf(browser({ cookie: "a=1; asp-review=token" }))?.own).toBe(true);
  });

  it.each([
    ["switched off on /privacy", { cookie: "x=1; asp-private=1" }],
    ["do not track", { dnt: "1" }],
    ["global privacy control", { "sec-gpc": "1" }],
    ["another website", { "sec-fetch-site": "cross-site" }],
    ["a robot", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }],
    ["a script", { "user-agent": "node" }],
    ["no browser at all", { "user-agent": "" }],
  ])("keeps nothing: %s", (_why, headers) => {
    expect(visitorOf(browser(headers))).toBeNull();
  });

  it("keeps the owner's own questions even when the browser says do not track, but not after switching it off", () => {
    expect(visitorOf(browser({ dnt: "1", cookie: "asp-review=token" }))?.own).toBe(true);
    expect(visitorOf(browser({ cookie: "asp-review=token; asp-private=1" }))).toBeNull();
  });

  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", "Phone · iPhone"],
    ["Mozilla/5.0 (Linux; Android 15; SM-X910)", "Tablet · Android"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Computer · Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Computer or iPad · Apple"],
    ["Something new", "Other"],
  ])("%s", (agent, name) => {
    expect(deviceName(agent)).toBe(name);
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
      topics: [{ name: "The soul", side: "understanding" }], filters: null, country: "DE", device: "Phone · Android", own: false,
      state: "ok", code: null,
    });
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
    await (await search("?q=soul&stream=1", browser({ dnt: "1" }))).text();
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
  const page = { what: "page", page: "/", came_from: null } as const;

  it("tries twice when the server stumbles, and logs neither question nor address", async () => {
    const kept = server({}, async () => new Response("", { status: 503 }));
    await save(VISITOR, page);
    expect(kept).toHaveLength(2);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).toContain("HTTP503");
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(/192\.0|library\.example/);
  });

  it("leaves the server in peace while the visit book is not there", async () => {
    const kept = server({}, async () => new Response("", { status: 404 }));
    await save(VISITOR, page);
    await save(VISITOR, page);
    expect(kept).toHaveLength(1);
  });

  it("replaces what a database cannot store, and nothing else", async () => {
    const kept = server({});
    await save(VISITOR, { ...page, page: "/a\u0000b\ud800c ṛṣṇa 🙏" });
    expect(kept[0].record.page).toBe("/a\ufffdb\ufffdc ṛṣṇa 🙏");
  });
});

describe("/api/visit", () => {
  it.each([
    [{ page: "/verse/bg/2/13", from: "google.com" }, { what: "page", page: "/verse/bg/2/13", came_from: "google.com" }],
    [{ page: "/", from: "https://evil/<script>" }, { what: "page", page: "/", came_from: null }],
    [{ id: "bf1643e4-f952", shelf: "dig", act: "open", nr: 3 }, { what: "act", id: "bf1643e4-f952", shelf: "dig", act: "open", nr: 3 }],
    [{ id: "bf1643e4-f952", shelf: "prabhupada", act: "seen", nr: -1 }, { what: "act", id: "bf1643e4-f952", shelf: "prabhupada", act: "seen", nr: null }],
  ])("reads %j", (told, record) => {
    expect(readTold(JSON.stringify(told))).toEqual(record);
  });

  it.each([
    "", "null", "[]", '{"page":"javascript:1"}', '{"page":"/review"}', '{"id":"bf1643e4-f952","shelf":"other","act":"seen"}',
    '{"id":"bf1643e4-f952","shelf":"dig","act":"delete"}', '{"id":"x","shelf":"dig","act":"open"}',
  ])("throws away %s", (body) => {
    expect(readTold(body)).toBeNull();
  });

  it("always answers 204, kept or not", async () => {
    const kept = server({});
    const tell = (body: string, headers = browser()) => VISIT(new NextRequest("http://localhost/api/visit", { method: "POST", body, headers }));
    expect((await tell('{"page":"/"}')).status).toBe(204);
    expect((await tell('{"page":"/"}', browser({ "sec-fetch-site": "cross-site" }))).status).toBe(204);
    expect((await tell("rubbish")).status).toBe(204);
    expect((await tell(`{"page":"/","x":"${"a".repeat(3000)}"}`)).status).toBe(204);
    await vi.waitFor(() => expect(kept).toHaveLength(1));
  });
});
