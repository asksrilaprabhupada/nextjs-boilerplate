/** "How this search went": what the server tells, and how the page says it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reasonText, reportCopyText, reportLines, reportMeaning, reportSummary } from "@/app/lib/39-search-report";
import { EmbeddingError } from "@/app/lib/03-embed";
import { runSearchV2, type PipelineInput } from "@/app/lib/search-v2/pipeline";
import type { RerankInput, RerankOutcome } from "@/app/lib/search-v2/rerank";
import type { Understanding } from "@/app/lib/search-v2/understand";
import { door, piece } from "./helpers/library";

const ONE = piece();
const found = [{ question: 1, id: ONE.id, points: 1 }];
const ANSWERS = { search_meaning: found, search_words: found, search_tags: found, read_pieces: [ONE], find_verse: [] };
const UNDERSTOOD: Understanding = {
  corrected: null, understandingTags: ["soul"], practiceTags: ["mind"], failure: null, tagListMissing: false,
  usage: { attempts: 1, promptTokens: 1, outputTokens: 1, durationMs: 900 },
};
const ranked = async ({ candidates }: RerankInput): Promise<RerankOutcome> => ({
  ranked: candidates, reranked: true, model: "test", billed: { search_units: 2 }, documentCount: candidates.length, degradedReason: null,
} as unknown as RerankOutcome);
const report = async (query: string, over: Partial<PipelineInput> = {}, answers: Parameters<typeof door>[0] = ANSWERS) =>
  (await runSearchV2({
    db: door(answers), query, requestId: "r1", understand: async () => UNDERSTOOD, embed: async () => [[0.1]], rerank: ranked, ...over,
  })).report;
const steps = (of: Awaited<ReturnType<typeof report>>) => Object.fromEntries(of.steps.map((s) => [s.step, s.reason ?? s.state]));

beforeEach(() => {
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("the report of a search", () => {
  it("tells every step of a healthy search", async () => {
    const out = await report("what is the soul");
    expect(steps(out)).toEqual({
      understanding: "done", meaning: "done", words: "done", topic: "done", ranking: "done", checking: "done",
    });
    expect(out.steps[0]).toMatchObject({ ms: 900, count: 2 });
    expect(reportSummary(out)).toMatch(/^\d+\.\d seconds, nothing missing$/);
    expect(reportMeaning(out)).toBe("");
    expect(JSON.stringify(out)).not.toMatch(/soul|mind/);
  });

  it("names the cause when the search by topic is missing, and says what that means", async () => {
    const out = await report("what is the soul", {}, { ...ANSWERS, search_tags: new Error("57014") });
    expect(steps(out).topic).toBe("57014");
    expect(reportLines(out).find((l) => l.key === "topic")?.text)
      .toBe("missing: the database stopped it after 10 seconds (57014)");
    expect(reportSummary(out)).toMatch(/1 step missing$/);
    expect(reportMeaning(out)).toMatch(/Your own words were searched in full/);
  });

  it("says that the topics are missing because the step before was", async () => {
    const out = await report("what is the soul", {
      understand: async () => ({ ...UNDERSTOOD, understandingTags: [], practiceTags: [], failure: "timeout" }),
    });
    expect(steps(out)).toMatchObject({ understanding: "timeout", topic: "no_topics" });
  });

  it("does not call a step missing that had nothing to do", async () => {
    const nothing: Understanding = { ...UNDERSTOOD, understandingTags: [], practiceTags: [], usage: { ...UNDERSTOOD.usage, attempts: 0 } };
    const out = await report("BG 2.13", { understand: async () => nothing });
    expect(steps(out)).toMatchObject({ understanding: "not_needed", topic: "not_needed", verse: "done" });
    expect(reportLines(out).find((l) => l.key === "verse")?.text).toBe("not found in these books");
  });

  it("tells a corrected spelling, and a real gap as a real gap", async () => {
    const out = await report("waht is the soul", {
      understand: async () => ({ ...UNDERSTOOD, corrected: "what is the soul" }),
      embed: async () => { throw new EmbeddingError("embedding_http_401"); },
    });
    expect(steps(out)).toMatchObject({ meaning: "embedding_http_401", spelling: "embedding_http_401", words: "done" });
    expect(reportMeaning(out)).toMatch(/may be less complete/);
  });

  it("can be copied with the question and the number of the search", async () => {
    const text = reportCopyText(await report("what is the soul"), "what is the soul", "abc-1");
    expect(text).toContain("Question: what is the soul");
    expect(text).toContain("- Reading your question: 2 topics picked, 0.9 s");
    expect(text).toContain("Ranked by test, billed: search_units 2");
    expect(text).toContain("Search number: abc-1");
  });

  it("has plain words for every kind of cause", () => {
    for (const code of ["too_slow", "timeout", "no_api_key", "embedding_http_401", "embedding_http_429", "HTTP429", "57014",
      "invalid_json", "tag_list_missing", "provider_error", "embedding_unreachable", "cohere_unavailable", "dropped_3", "ECONNRESET", "HTTP502"]) {
      expect(reasonText(code), code).not.toBe("it failed");
    }
    expect(reasonText("something else")).toBe("it failed");
  });
});
