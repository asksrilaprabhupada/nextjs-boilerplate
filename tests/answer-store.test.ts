/** One question is searched once: the same answer for both pages, after a reload, and after a missing step. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ask,
  askQuestion,
  COMPLETION_HOLD_MS,
  forgetAnswers,
  KEPT_ANSWER_SCRIPT,
  partParams,
  read,
  subscribe,
  TIMEOUT_MS,
  warmUp,
} from "@/app/lib/38-answer-store";
import { answerSearchParams } from "@/app/lib/22-search-navigation";
import { advancedSearchParams } from "@/app/lib/33-advanced-address";
import { NO_CHOICE } from "@/app/lib/types/02-advanced";

const Q = "How do I bear a loss?";
const HIS = answerSearchParams(Q);
const THEIRS = advancedSearchParams(Q);
const FILTERED = advancedSearchParams(Q, { ...NO_CHOICE, by: ["jiva-gosvami"] });

class FakeStream {
  static all: FakeStream[] = [];
  onerror: (() => void) | null = null;
  closed = false;
  private readonly heard = new Map<string, ((e: { data: string }) => void)[]>();
  constructor(readonly address: string) { FakeStream.all.push(this); }
  addEventListener(event: string, hear: (e: { data: string }) => void) {
    this.heard.set(event, [...(this.heard.get(event) ?? []), hear]);
  }
  send(event: string, data: unknown = {}) {
    if (!this.closed) this.heard.get(event)?.forEach((hear) => hear({ data: JSON.stringify(data) }));
  }
  drop() { if (!this.closed) this.onerror?.(); }
  close() { this.closed = true; }
}

function fakeStorage(room = Infinity): Storage {
  const kept = new Map<string, string>();
  return {
    get length() { return kept.size; },
    clear: () => kept.clear(),
    key: (i) => [...kept.keys()][i] ?? null,
    getItem: (key) => kept.get(key) ?? null,
    removeItem: (key) => { kept.delete(key); },
    setItem: (key, value) => {
      const others = [...kept].reduce((sum, [k, v]) => (k === key ? sum : sum + v.length), 0);
      if (others + value.length > room) throw new DOMException("full", "QuotaExceededError");
      kept.set(key, value);
    },
  };
}

const plain = vi.fn<(address: string) => Promise<Response>>();
const stage = { stage: "searching", pct: 45, label: "Searching…" };

beforeEach(() => {
  vi.useFakeTimers();
  FakeStream.all = [];
  plain.mockReset().mockImplementation(async () => Response.json({ from: "plain" }));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("EventSource", FakeStream);
  vi.stubGlobal("fetch", plain);
  vi.stubGlobal("sessionStorage", fakeStorage());
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  forgetAnswers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("one question, one search", () => {
  it("brings both answers in one request, each when it is ready", () => {
    askQuestion(`  ${Q} `);
    ask(HIS);
    ask(THEIRS);
    expect(FakeStream.all.map((s) => s.address)).toEqual([`/api/search?${HIS}&both=1&stream=1`]);
    const [stream] = FakeStream.all;

    stream.send("stage", stage);
    expect(read(HIS)).toMatchObject({ status: "searching", stage: { stage: "searching" } });
    stream.send("result", { from: "his" });
    expect(read(HIS)).toMatchObject({ status: "landed", answer: { from: "his" } });
    expect(read(THEIRS)?.status).toBe("searching");
    expect(stream.closed).toBe(false);

    stream.send("acharyas", { from: "theirs" });
    expect(read(THEIRS)?.answer).toEqual({ from: "theirs" });
    expect(stream.closed).toBe(true);
    vi.advanceTimersByTime(COMPLETION_HOLD_MS);
    expect(read(HIS)?.status).toBe("ready");

    // Going to and fro asks for nothing any more.
    ask(THEIRS);
    ask(HIS);
    expect(FakeStream.all).toHaveLength(1);
    expect(plain).not.toHaveBeenCalled();
  });

  it("keeps an answer with a missing step, and does not search it a second time by itself", () => {
    ask(HIS);
    FakeStream.all[0].send("result", { degraded: true });
    FakeStream.all[0].send("acharyas", { degraded: true });
    ask(THEIRS);
    ask(HIS);
    expect(FakeStream.all).toHaveLength(1);
  });

  it("searches anew only when asked to, and shows the old answer meanwhile", () => {
    ask(HIS);
    FakeStream.all[0].send("result", { n: 1 });
    FakeStream.all[0].send("acharyas", { n: 1 });
    ask(HIS, { again: true });
    expect(FakeStream.all[1].address).toBe(`/api/search?${HIS}&stream=1`);
    expect(read(HIS)).toMatchObject({ status: "searching", answer: { n: 1 } });
    FakeStream.all[1].send("result", { n: 2 });
    expect(read(HIS)).toMatchObject({ status: "ready", answer: { n: 2 } });

    // In vain: the old answer is still an answer.
    ask(HIS, { again: true });
    FakeStream.all[2].send("failure");
    expect(read(HIS)).toMatchObject({ status: "ready", answer: { n: 2 } });
  });

  it("asks for filtered books alone, and for his answer alone beside them", () => {
    ask(FILTERED);
    ask(HIS, { alone: true });
    expect(FakeStream.all.map((s) => s.address)).toEqual([
      `/api/search?${FILTERED}&stream=1`,
      `/api/search?${HIS}&stream=1`,
    ]);
  });
});

describe("a message with several questions", () => {
  const several = (from: string) => ({
    query: Q,
    several: [
      { words: "what is the soul", question: "What is the soul?", requestId: "1", answer: { from } },
      { words: "and the mind", question: "What is the mind?", requestId: "2", answer: null, code: "SEARCH_FAILED" },
    ],
    later: [],
  });
  const [SOUL, MIND] = ["What is the soul?", "What is the mind?"].map((question) => partParams(HIS, question));

  it("knows the answer of each question as if it had been asked alone", () => {
    ask(HIS);
    FakeStream.all[0].send("result", several("his"));
    FakeStream.all[0].send("acharyas", several("theirs"));
    ask(SOUL);
    ask(partParams(THEIRS, "What is the soul?"));
    expect(read(SOUL)).toMatchObject({ status: "ready", answer: { from: "his" } });
    expect(read(partParams(THEIRS, "What is the soul?"))).toMatchObject({ status: "ready", answer: { from: "theirs" } });
    expect(FakeStream.all).toHaveLength(1);

    // After a reload too.
    forgetAnswers();
    read(HIS);
    expect(read(SOUL)).toMatchObject({ status: "ready", answer: { from: "his" } });
  });

  it("asks again for a question that failed, for that one only and never cut into questions again", () => {
    ask(HIS);
    FakeStream.all[0].send("result", several("his"));
    FakeStream.all[0].send("acharyas", several("theirs"));
    expect(read(MIND)).toMatchObject({ status: "failed", answer: null });
    ask(MIND, { again: true });
    expect(FakeStream.all[1].address).toContain(`/api/search?${MIND}`);
    expect(new URLSearchParams(MIND).get("one")).toBe("1");
    FakeStream.all[1].send("result", { from: "again" });
    expect(read(MIND)?.answer).toEqual({ from: "again" });
  });

  it("keeps the filters of the ācāryas' books for one question", () => {
    const own = new URLSearchParams(partParams(FILTERED, "What is the soul?"));
    const whole = new URLSearchParams(FILTERED);
    whole.set("q", "What is the soul?");
    whole.set("one", "1");
    expect(Object.fromEntries(own)).toEqual(Object.fromEntries(whole));
  });
});

describe("after a reload, or when the phone put the tab to sleep", () => {
  it("reads both answers from the tab and searches nothing", () => {
    ask(HIS);
    FakeStream.all[0].send("result", { from: "his" });
    FakeStream.all[0].send("acharyas", { from: "theirs" });
    forgetAnswers();
    expect(read(HIS)).toMatchObject({ status: "ready", answer: { from: "his" } });
    ask(THEIRS);
    expect(read(THEIRS)?.answer).toEqual({ from: "theirs" });
    expect(FakeStream.all).toHaveLength(1);
  });

  it("tells the page before the first paint that the answer is kept", () => {
    ask(HIS);
    FakeStream.all[0].send("result", { from: "his" });
    const set = vi.fn();
    vi.stubGlobal("document", { documentElement: { setAttribute: set } });
    vi.stubGlobal("location", { pathname: "/search", search: `?${HIS}` });
    (0, eval)(KEPT_ANSWER_SCRIPT);
    expect(set).toHaveBeenCalledWith("data-kept", "");
    set.mockClear();
    vi.stubGlobal("location", { pathname: "/search", search: `?${HIS}&one=1` });
    (0, eval)(KEPT_ANSWER_SCRIPT);
    vi.stubGlobal("location", { pathname: "/search", search: "?q=another" });
    (0, eval)(KEPT_ANSWER_SCRIPT);
    expect(set).not.toHaveBeenCalled();
  });

  it("forgets an answer after half a day", () => {
    ask(HIS);
    FakeStream.all[0].send("result", { from: "his" });
    forgetAnswers();
    vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
    expect(read(HIS)).toBeUndefined();
  });

  it("makes room by dropping the oldest, and lives without any storage", () => {
    vi.stubGlobal("sessionStorage", fakeStorage(900));
    const long = "x".repeat(300);
    for (const [i, q] of ["one", "two", "three"].entries()) {
      ask(answerSearchParams(q));
      FakeStream.all[i].send("result", { q, long });
    }
    forgetAnswers();
    expect(read(answerSearchParams("three"))?.answer).toMatchObject({ q: "three" });
    expect(read(answerSearchParams("one"))).toBeUndefined();

    vi.stubGlobal("sessionStorage", undefined);
    ask(answerSearchParams("four"));
    FakeStream.all[3].send("result", { q: "four" });
    expect(read(answerSearchParams("four"))?.answer).toEqual({ q: "four" });
  });
});

describe("when something fails", () => {
  it("keeps the two answers apart: one may fail and the other come", () => {
    ask(HIS);
    const [stream] = FakeStream.all;
    stream.send("acharyas_failure", { error: "x" });
    expect(read(THEIRS)).toMatchObject({ status: "failed", failure: "server" });
    stream.send("result", { from: "his" });
    expect(read(HIS)?.answer).toEqual({ from: "his" });
    // Opening Advanced now tries once more, for that shelf only.
    ask(THEIRS);
    expect(FakeStream.all[1].address).toBe(`/api/search?${THEIRS}&stream=1`);
  });

  it("does not repeat a search that was already running when the line broke", () => {
    ask(HIS);
    FakeStream.all[0].send("stage", stage);
    FakeStream.all[0].drop();
    expect(read(HIS)).toMatchObject({ status: "failed", failure: "dropped" });
    expect(FakeStream.all[0].closed).toBe(true);
    expect(plain).not.toHaveBeenCalled();
  });

  it("asks once in the plain way when there never was a stream", async () => {
    ask(HIS);
    FakeStream.all[0].drop();
    await vi.advanceTimersByTimeAsync(COMPLETION_HOLD_MS + 1);
    expect(plain.mock.calls.map(([address]) => address)).toEqual([`/api/search?${HIS}`, `/api/search?${THEIRS}`]);
    expect(read(HIS)).toMatchObject({ status: "ready", answer: { from: "plain" } });

    plain.mockImplementation(async () => new Response("", { status: 503 }));
    ask(answerSearchParams("another"));
    FakeStream.all[1].drop();
    await vi.advanceTimersByTimeAsync(1);
    expect(read(answerSearchParams("another"))).toMatchObject({ status: "failed", failure: "server" });
  });

  it("gives up after its time and says so", () => {
    ask(HIS);
    vi.advanceTimersByTime(TIMEOUT_MS);
    expect(read(HIS)).toMatchObject({ status: "failed", failure: "timeout" });
    expect(FakeStream.all[0].closed).toBe(true);
  });
});

it("tells the pages about every change, until they leave", () => {
  const heard = vi.fn();
  const leave = subscribe(heard);
  ask(HIS);
  expect(heard).toHaveBeenCalled();
  leave();
  heard.mockClear();
  FakeStream.all[0].send("result", {});
  expect(heard).not.toHaveBeenCalled();
});

it("wakes the search up once in a while, and never with a question", () => {
  warmUp();
  warmUp();
  expect(plain.mock.calls).toEqual([["/api/search?warm=1"]]);
});
