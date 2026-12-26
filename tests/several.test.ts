/** One message with several questions: each gets its own whole answer, and nothing a visitor asked is lost. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenAiLike } from "@/app/lib/search-v2/ask-model";
import type { PipelineInput } from "@/app/lib/search-v2/pipeline";
import { runSearchV2 } from "@/app/lib/search-v2/pipeline";
import type { RerankInput, RerankOutcome } from "@/app/lib/search-v2/rerank";
import { answerEach } from "@/app/lib/search-v2/several";
import { acceptParts, splitMessage, type MessagePart } from "@/app/lib/search-v2/split";
import type { UnderstandInput, Understanding } from "@/app/lib/search-v2/understand";
import type { SeveralAnswers } from "@/app/lib/types/01-search";
import { door, purport } from "./helpers/library";

const MESSAGE = "Hare Krishna! What is the  soul? And how many rounds should I chant, and what if I miss them";
const pick = (words: string, question = "") => ({ words, question });

describe("where the questions stand", () => {
  it("cuts the words out of the visitor's own message", () => {
    const parts = acceptParts(MESSAGE, [
      pick("what is the soul"), pick("how many rounds should I chant"), pick("what if I miss them", "What if I miss my rounds?"),
    ]);
    expect(parts).toEqual([
      { words: "What is the soul?", question: "What is the soul?" },
      { words: "how many rounds should I chant", question: "how many rounds should I chant" },
      { words: "what if I miss them", question: "What if I miss my rounds?" },
    ]);
  });

  it.each([
    ["a single question", [pick("What is the soul?")]],
    ["words the visitor never wrote", [pick("What is the soul?"), pick("How many rounds must I chant?")]],
    ["half a word", [pick("hat is the soul"), pick("how many rounds should I chant")]],
    ["another order", [pick("how many rounds should I chant"), pick("What is the soul?")]],
    ["a question left over", [pick("how many rounds should I chant"), pick("what if I miss them")]],
    ["the same question twice", [pick("What is the soul?"), pick("how many rounds should I chant", "what is the soul")]],
    ["nothing", [pick(""), pick(" ")]],
  ])("stays one question: %s", (_why, picked) => {
    expect(acceptParts(MESSAGE, picked)).toEqual([]);
  });

  it("begins a question after the word that joined it to the one before", () => {
    const parts = acceptParts("Why is Krishna blue and why the bell? Also, and which books? Android phones?", [
      pick("Why is Krishna blue"), pick("and why the bell?"), pick("Also, and which books?"), pick("Android phones?"),
    ]);
    expect(parts.map((part) => part.words)).toEqual(["Why is Krishna blue", "why the bell?", "which books?", "Android phones?"]);
  });

  it("does not mind other quotation marks, and searches the words when the completed question became another text", () => {
    const parts = acceptParts("What’s maya? Who is Rādhārāṇī?", [
      pick("What's maya?", "x".repeat(400)), pick("Who is Rādhārāṇī?", "Rā"),
    ]);
    expect(parts.map((part) => part.words)).toEqual(["What’s maya?", "Who is Rādhārāṇī?"]);
    expect(parts.map((part) => part.question)).toEqual(["What’s maya?", "Who is Rādhārāṇī?"]);
  });
});

describe("asking for the questions of a message", () => {
  const TWO = "What is the soul? How do I control it?";
  const FOUND = [pick("What is the soul?"), pick("How do I control it?", "How do I control the mind?")];
  const model = (...answers: (object | Error)[]) => {
    const asked: string[] = [];
    const client: GenAiLike = {
      models: {
        generateContent: async ({ contents }) => {
          const answer = answers[Math.min(asked.push(contents), answers.length) - 1];
          if (answer instanceof Error) throw answer;
          return { text: JSON.stringify(answer) };
        },
      },
    };
    return { asked, client };
  };
  const split = (message: string, client: GenAiLike) => splitMessage({ message, requestId: "r1", client });
  beforeEach(() => { vi.spyOn(console, "warn").mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  it("gives the questions in the visitor's own words, with what is searched for each", async () => {
    const { asked, client } = model({ questions: FOUND, one_subject: false });
    expect(await split(TWO, client)).toEqual([
      { words: "What is the soul?", question: "What is the soul?" },
      { words: "How do I control it?", question: "How do I control the mind?" },
    ]);
    expect(asked[0].endsWith(`MESSAGE: ${JSON.stringify(TWO)}`)).toBe(true);
  });

  it("keeps questions together that belong to one subject", async () => {
    expect(await split(TWO, model({ questions: FOUND, one_subject: true }).client)).toEqual([]);
  });

  it.each(["BG 2.13", "What is maya?"])("asks nobody about %s", async (message) => {
    const { asked, client } = model({ questions: FOUND, one_subject: false });
    expect(await split(message, client)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("asks a second time after a fault, and leaves the message whole when the model is gone", async () => {
    const again = model(Object.assign(new Error("busy"), { status: 503 }), { questions: FOUND, one_subject: false });
    expect(await split(TWO, again.client)).toHaveLength(2);
    const gone = model(Object.assign(new Error("no such model"), { status: 404 }));
    expect(await split(TWO, gone.client)).toEqual([]);
    expect(gone.asked).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("search.split_failed"));
  });
});

describe("answering each question", () => {
  const understand = async ({ question }: UnderstandInput): Promise<Understanding> => ({
    corrected: null, understandingTags: [`tag for ${question}`], practiceTags: [], failure: null, tagListMissing: false,
    usage: { attempts: 1, promptTokens: 1, outputTokens: 1, durationMs: 1 },
  });
  const part = (n: number): MessagePart => ({ words: `words ${n}`, question: `question ${n}` });
  const PIECE = purport("2/20", 1);
  const LIBRARY = {
    search_meaning: [{ question: 1, id: PIECE.id, points: 1 }], search_words: [{ question: 1, id: PIECE.id, points: 1 }],
    search_tags: [], read_pieces: [PIECE],
  };
  const judged: string[] = [];
  const rerank = async ({ question, candidates }: RerankInput): Promise<RerankOutcome> => {
    judged.push(question);
    if (question === "question 2") throw new Error("a fault nobody expected");
    return { ranked: candidates.map((c) => ({ ...c, rerankScore: 1 })), reranked: true, model: "test", documentCount: candidates.length, providerCallCount: 1, degradedReason: null } as unknown as RerankOutcome;
  };
  const IDS = ["id-1", "id-2", "id-3", "id-4"];
  const ask = (parts: MessagePart[], over: Partial<PipelineInput> = {}) => {
    const db = door(LIBRARY);
    const out = answerEach({
      db, query: "the whole message", requestId: "whole", embed: async (texts) => texts.map(() => [0.1]), rerank,
      understand, split: async () => parts, ...over,
    }, IDS, async (one) => ({ query: one.query, id: one.requestId, tags: (await runSearchV2(one)).telemetry.understandingTags }));
    return { db, out };
  };

  beforeEach(() => {
    judged.length = 0;
    for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("takes the same road as always for one question", async () => {
    const { out } = ask([]);
    expect(await out).toEqual({ query: "the whole message", id: "whole", tags: ["tag for the whole message"] });
    expect(judged).toEqual(["the whole message"]);
  });

  it("searches and judges each question by itself, and never judges the whole message", async () => {
    const { db, out } = ask([part(1), part(3)]);
    expect(await out).toEqual({
      query: "the whole message",
      several: [
        { words: "words 1", question: "question 1", requestId: "id-1", answer: { query: "question 1", id: "id-1", tags: ["tag for question 1"] } },
        { words: "words 3", question: "question 3", requestId: "id-2", answer: { query: "question 3", id: "id-2", tags: ["tag for question 3"] } },
      ],
      later: [],
    });
    expect(judged).toEqual(["question 1", "question 3"]);
    expect(db.calls.filter((c) => c.fn === "search_words").map((c) => (c.args.questions as string[])[0]))
      .toEqual(["the whole message", "question 1", "question 3"]);
  });

  it("answers four at once and offers the others", async () => {
    const { out } = ask([1, 3, 4, 5, 6, 7].map(part));
    const { several, later } = (await out) as SeveralAnswers<object>;
    expect(several.map((one) => one.words)).toEqual(["words 1", "words 3", "words 4", "words 5"]);
    expect(later).toEqual(["words 6", "words 7"]);
  });

  it("lets one question fail without the others, and is a failure only when all failed", async () => {
    const { several } = (await ask([part(1), part(2)]).out) as SeveralAnswers<object>;
    expect(several[0].answer).not.toBeNull();
    expect(several[1]).toEqual({ words: "words 2", question: "question 2", requestId: "id-2", answer: null, code: "internal_error" });
    await expect(ask([part(2), { ...part(2), words: "words 2 again" }]).out).rejects.toThrow("a fault nobody expected");
  });
});
