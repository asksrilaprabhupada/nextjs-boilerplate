/** The whole search, from question to answer, over a made-up library. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmbeddingError } from "@/app/lib/03-embed";
import { adaptToSearchResults } from "@/app/lib/search-v2/adapt";
import { SearchInfrastructureError } from "@/app/lib/search-v2/errors";
import type { Piece } from "@/app/lib/search-v2/library";
import { runSearchV2, type PipelineInput } from "@/app/lib/search-v2/pipeline";
import type { RerankInput, RerankOutcome } from "@/app/lib/search-v2/rerank";
import type { Understanding } from "@/app/lib/search-v2/understand";
import { door, letter, piece, purport, talk, verse } from "./helpers/library";

const LIBRARY: Piece[] = [
  verse("2/13", {
    sanskrit: "देहिनोऽस्मिन्", transliteration: "dehino 'smin", synonyms: "dehinaḥ — of the embodied",
    purport: [{ id: "x", body: "[The whole purport.]", writer: "Srila Prabhupada", role: null, link: null }],
  }),
  purport("2/20", 1), talk(), letter(), piece(),
];
const byId = new Map(LIBRARY.map((p) => [p.id, p]));
const [VERSE, PURPORT, TALK, LETTER, PROSE] = LIBRARY.map((p) => p.id);

const PROSE_PARAGRAPH = LIBRARY[4].paragraphs![0];

const found = (...ids: string[]) => ids.map((id, i) => ({ question: 1, id, points: 10 - i }));

const ANSWERS = {
  search_meaning: found(PURPORT, PROSE),
  search_words: found(TALK, PURPORT),
  search_tags: found(LETTER),
  find_verse: [{ id: VERSE, verse_id: "bg/2/13" }],
  read_pieces: (args: Record<string, unknown>) =>
    (args.ids as string[]).flatMap((id) => byId.get(id) ?? []),
};

const UNDERSTOOD: Understanding = {
  corrected: null, understandingTags: ["soul"], practiceTags: [], failure: null, tagListMissing: false,
  usage: { attempts: 1, promptTokens: 1, outputTokens: 1, durationMs: 1 },
};

/** Judges in reverse, so that a real ranking is visible. */
const reversing = async ({ candidates }: RerankInput): Promise<RerankOutcome> => ({
  ranked: [...candidates].reverse().map((c, i) => ({ ...c, rerankScore: 0.9 - i / 10 })),
  reranked: true, model: "test", documentCount: candidates.length, providerCallCount: 1,
  providerResponseCount: 1, degradedReason: null,
} as unknown as RerankOutcome);

const search = (query: string, answers: Parameters<typeof door>[0] = ANSWERS, over: Partial<PipelineInput> = {}) => {
  const db = door(answers);
  const out = runSearchV2({
    db, query, requestId: "r1",
    understand: async () => UNDERSTOOD,
    embed: async (texts) => texts.map(() => [0.1, 0.2]),
    rerank: reversing,
    ...over,
  });
  return { db, out };
};

beforeEach(() => {
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("a healthy search", () => {
  it("joins what the three searches found and prints it in the reranker's order", async () => {
    const { out } = search("what is the soul");
    const { passages, telemetry } = await out;
    expect(passages.map((p) => p.piece.id).sort()).toEqual([PURPORT, TALK, LETTER, PROSE].sort());
    const scores = passages.map((p) => p.candidate.rerankScore as number);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(telemetry.degradedStages).toEqual([]);
  });

  it("asks only his shelf, and sends the question as typed", async () => {
    const { db, out } = search("waht is the soul", ANSWERS, {
      understand: async () => ({ ...UNDERSTOOD, corrected: "what is the soul" }),
    });
    await out;
    const words = db.calls.filter((c) => c.fn === "search_words");
    expect(words.map((c) => c.args.questions)).toEqual([["waht is the soul"], ["what is the soul"]]);
    const searches = db.calls.filter((c) => c.fn.startsWith("search_"));
    expect(new Set(searches.map((c) => c.args.which))).toEqual(new Set(["prabhupada"]));
  });

  it("opens a verse named in the question, first, even when no search found it", async () => {
    const { db, out } = search("what does BG 2.13 say about the soul?");
    const { passages } = await out;
    expect(passages[0].piece.id).toBe(VERSE);
    expect(db.calls.find((c) => c.fn === "find_verse")?.args).toEqual({ place: "bg/2", verse: "13" });
  });

  it("sends the page everything it prints, and nothing a model wrote", async () => {
    const { out } = search("BG 2.13", ANSWERS, {
      understand: async () => ({ ...UNDERSTOOD, corrected: "MODEL TEXT", understandingTags: ["model-tag"] }),
    });
    const wire = adaptToSearchResults("BG 2.13", await out);
    expect(wire.passages[0]).toMatchObject({
      type: "verse",
      reference: "BG 2.13",
      label: "Bhagavad-gītā 2.13 · Translation",
      text: "[Translation of 2/13.]",
      purport: "[The whole purport.]",
      purportLabel: "Purport · Śrīla Prabhupāda",
      url: "https://vedabase.io/en/library/bg/2/13/",
      book: "Bhagavad-gītā As It Is",
      chapter: "Chapter 2",
    });
    expect(wire.passages.every((p) => p.text.trim())).toBe(true);
    expect(wire.totalResults).toBe(wire.passages.length + wire.additional.length);
    expect(JSON.stringify(wire)).not.toMatch(/MODEL TEXT|model-tag/);
    expect(wire).toMatchObject({ degraded: false, retrievalStatus: "complete", degradedSources: [], rankingUnavailable: false });
  });
});

describe("when something is missing", () => {
  it("goes on without the language model and admits it", async () => {
    const { out } = search("what is the soul", ANSWERS, {
      understand: async () => ({ ...UNDERSTOOD, understandingTags: [], failure: "timeout" }),
    });
    const wire = adaptToSearchResults("q", await out);
    expect(wire.passages.length).toBeGreaterThan(0);
    expect(wire).toMatchObject({ degraded: true, retrievalStatus: "complete", degradedSources: [] });
  });

  it("leaves out a passage whose words do not match, without calling the search incomplete", async () => {
    const changed = piece({ paragraphs: [{ ...PROSE_PARAGRAPH, body: "Other words." }] });
    const answers = (texts: Map<string, Piece>) => ({
      ...ANSWERS,
      read_pieces: (args: Record<string, unknown>) => (args.ids as string[]).flatMap((id) => texts.get(id) ?? []),
    });
    const one = adaptToSearchResults("q", await search("what is the soul", answers(new Map([...byId, [PROSE, changed]]))).out);
    expect(one.passages.map((p) => p.type)).toHaveLength(3);
    expect(one).toMatchObject({ droppedBlocks: 1, degraded: false, degradedSources: [], rankingUnavailable: false });

    // Nothing left to show is another matter: that answer is not a good one.
    const all = new Map([...byId].map(([id, p]) => [id, { ...p, translation: "Other words.", paragraphs: [] }]));
    const none = adaptToSearchResults("q", await search("what is the soul", answers(all)).out);
    expect(none.passages).toEqual([]);
    expect(none.degraded).toBe(true);
  });

  it("goes on without the search by meaning, and names it", async () => {
    const { db, out } = search("what is the soul", ANSWERS, { embed: async () => { throw new EmbeddingError("embedding_http_401"); } });
    const wire = adaptToSearchResults("q", await out);
    expect(db.calls.some((c) => c.fn === "search_meaning")).toBe(false);
    expect(wire.retrievalStatus).toBe("degraded");
    expect(wire.degradedSources).toEqual([{ source: "Search by meaning", reason: "embedding_http_401" }]);
    expect(wire.passages.length).toBeGreaterThan(0);
  });

  it("does not wait for a slow search by topic", async () => {
    const quick = door(ANSWERS);
    const db = {
      rpc: (fn: string, args?: Record<string, unknown>) =>
        fn === "search_tags" ? new Promise<never>(() => undefined) : quick.rpc(fn, args),
    };
    const { telemetry, passages } = await runSearchV2({
      db, query: "what is the soul", requestId: "r1",
      understand: async () => UNDERSTOOD, embed: async () => [[0.1]], rerank: reversing,
    });
    expect(passages.length).toBeGreaterThan(0);
    expect(telemetry.failedLanes).toEqual([{ source: "Search by topic", reason: "too_slow" }]);
  });

  it("is an error, never an empty answer, when no search could be made", async () => {
    const down = new Error("57014");
    const { out } = search("what is the soul", { search_meaning: down, search_words: down, search_tags: down });
    await expect(out).rejects.toBeInstanceOf(SearchInfrastructureError);
  });

  it("is an honest empty answer when every search found nothing", async () => {
    const { out } = search("zzz", { ...ANSWERS, search_meaning: [], search_words: [], search_tags: [] });
    const wire = adaptToSearchResults("zzz", await out);
    expect(wire).toMatchObject({ totalResults: 0, degraded: false });
  });
});
