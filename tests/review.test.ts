/** The review page's one address, and the helpers that put numbers into words. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/review/route";
import { barsOf, compared, countryName, didWords, scale, when, type DayCount, type KeptAct } from "@/app/lib/43-review";

const HOME = { "sec-fetch-site": "same-origin" };
const post = (body: unknown, headers: Record<string, string> = HOME) =>
  POST(new NextRequest("http://localhost/api/review", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers }));
const reply = (body: unknown, status = 200) => {
  const send = vi.fn((_address: string, _init: RequestInit) => Promise.resolve(Response.json(body, { status })));
  vi.stubGlobal("fetch", send);
  return send;
};

beforeEach(() => {
  vi.stubEnv("LIBRARY_API_URL", "https://library.example/door");
  vi.stubEnv("LIBRARY_API_KEY", "secret-key");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/api/review", () => {
  it("refuses other websites, unknown asks and rubbish before anything is asked", async () => {
    const send = reply({});
    expect((await post({ ask: "overview" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post({ ask: "overview" }, {})).status).toBe(403);
    expect((await post({ ask: "overview" }, { origin: "https://other.example", host: "localhost" })).status).toBe(403);
    expect((await post({ ask: "save" })).status).toBe(400);
    expect((await post({ ask: "tidy" })).status).toBe(400);
    expect((await post("rubbish")).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the token in a cookie no script can read and never sends it to the page", async () => {
    reply({ token: "the-token" });
    const response = await post({ ask: "sign-in", password: "four plain words 12" });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^asp-review=the-token;/);
    for (const part of ["HttpOnly", "Secure", "SameSite=strict", "Path=/"]) expect(cookie).toContain(part);
    expect(await response.text()).not.toContain("the-token");
  });

  it("passes the question on with the key and the token, and the answer back", async () => {
    const send = reply({ rows: [], more: false });
    const response = await post({ ask: "questions", days: 7 }, { ...HOME, cookie: "asp-review=the-token" });
    expect(await response.json()).toEqual({ rows: [], more: false });
    expect(response.headers.get("cache-control")).toContain("no-store");
    const [address, init] = send.mock.calls[0];
    expect(address).toBe("https://library.example/door/visits/questions");
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-key", "X-Review": "the-token" });
    expect(JSON.parse(String(init.body))).toEqual({ days: 7 });
  });

  it.each([
    [403, "signed_out", 401, "signed_out"], [403, "password", 403, "password"], [429, "wait", 429, "wait"],
    [404, "function", 503, "not_there"], [502, undefined, 503, "not_there"], [400, "22P02", 503, "unknown"],
  ])("says plainly what is wrong: %s %s", async (status, code, shown, trouble) => {
    reply({ code }, status);
    const response = await post({ ask: "overview" }, { ...HOME, cookie: "asp-review=old" });
    expect(response.status).toBe(shown);
    expect(await response.json()).toEqual({ code: trouble });
    expect(response.headers.get("set-cookie")?.includes("Max-Age=0") ?? false).toBe(trouble === "signed_out");
  });

  it("says so when our server does not answer or is not set up", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect((await post({ ask: "overview" })).status).toBe(503);
    vi.stubEnv("LIBRARY_API_KEY", "");
    expect(await (await post({ ask: "overview" })).json()).toEqual({ code: "not_there" });
  });
});

describe("numbers in words", () => {
  const stretch = (days: number): DayCount[] => Array.from({ length: days }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 25 - (days - 1 - i))).toISOString().slice(0, 10), visitors: 1, questions: 2,
  }));
  const sum = (days: number) => barsOf(stretch(days)).reduce((all, bar) => all + bar.questions, 0);

  it("draws days, then weeks, then months, and loses nothing", () => {
    expect(barsOf(stretch(30))).toHaveLength(30);
    expect(barsOf(stretch(30)).at(-1)).toEqual({ name: "25 Dec", visitors: 1, questions: 2 });
    expect(barsOf(stretch(70))).toHaveLength(10);
    expect(barsOf(stretch(70)).at(-1)).toEqual({ name: "from 19 Dec", visitors: 7, questions: 14 });
    expect(barsOf(stretch(360)).at(-1)?.name).toBe("Dec 26");
    for (const days of [30, 71, 360]) expect(sum(days)).toBe(2 * days);
  });

  it("puts a round number at the top of a chart", () => {
    expect(scale(0)).toEqual([0, 1]);
    expect(scale(7)).toEqual([0, 2, 4, 6, 8]);
    expect(scale(950)).toEqual([0, 500, 1000]);
    for (const most of [1, 3, 9, 41, 333, 12_345]) expect(scale(most).at(-1)).toBeGreaterThanOrEqual(most);
  });

  it("compares only with a time in which something was kept", () => {
    expect(compared(12, 9, 7)).toBe("3 more than the 7 days before");
    expect(compared(2, 9, 1)).toBe("7 fewer than yesterday");
    expect(compared(9, 9, 30)).toBe("same as the 30 days before");
    expect(compared(9, 0, 7)).toBeNull();
    expect(compared(9, undefined, null)).toBeNull();
  });

  it("tells times in Germany and countries by name", () => {
    expect(when("2026-12-25T14:58:22.1+00:00")).toBe("Fri 25 Dec, 15:58");
    expect(when("2026-07-01T22:30:00Z")).toBe("Thu 2 Jul, 00:30");
    expect(countryName("DE")).toBe("Germany");
    expect(countryName("")).toBe("Not known");
  });

  it("tells what a visitor did, in order, with the furthest passage once", () => {
    const act = (at: number, shelf: KeptAct["shelf"], what: KeptAct["act"], nr: number | null = null): KeptAct =>
      ({ at: `2026-12-25T10:00:0${at}Z`, shelf, act: what, nr });
    expect(didWords([
      act(1, "prabhupada", "seen"), act(2, "prabhupada", "reach", 4), act(3, "prabhupada", "read", 2),
      act(4, "dig", "seen"), act(5, "dig", "open", 9), act(6, "prabhupada", "reach", 12), act(7, "acharyas", "copy", 1),
    ]).map((line) => line.words)).toEqual([
      "Saw Śrīla Prabhupāda's answer", "Read passage 2 in full, in Śrīla Prabhupāda's answer", "Opened Dig Deeper",
      "Opened the source of line 9, in Dig Deeper", "Read down to passage 12 of Śrīla Prabhupāda's answer", "Copied passage 1, in the ācāryas' passages",
    ]);
  });
});
