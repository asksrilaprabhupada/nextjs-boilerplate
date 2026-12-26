/**
 * 42-keep-answers.ts — The question and its exact answers, on their way to the visit book
 *
 * Server code, used by app/api/search/route.ts. It notes what the search sends to
 * the visitor and hands it over when the visitor has everything (40-visits.ts):
 * the question, what the language model read in it, and each answer as the very
 * JSON the page received, a failed one with its short code. Who asked is not in it.
 *
 * A message that held several questions (search-v2/several.ts) is kept as those
 * questions, each with its own answer and under its own id, so that each can be
 * reviewed by itself. Nothing says that they came together.
 */
import { afterResponse, mayKeep, save, type KeptTopic, type VisitRecord } from "@/app/lib/40-visits";
import type { Tag } from "@/app/lib/search-v2/library";
import type { sharedWork } from "@/app/lib/search-v2/together";
import type { Understanding } from "@/app/lib/search-v2/understand";
import type { SeveralAnswers } from "@/app/lib/types/01-search";
import { FILTER_GROUPS, type AdvancedFilters, type FilterChoice } from "@/app/lib/types/02-advanced";

type Shared = ReturnType<typeof sharedWork>;
type AnswerRecord = Extract<VisitRecord, { what: "answer" }>;
type Outcome = Pick<AnswerRecord, "shelf" | "state" | "code" | "ms"> & { json: string | null };

/** What is looked at in an answer; the rest is stored as it is. */
interface StoredAnswer { degraded?: boolean; filters?: AdvancedFilters }

export interface AnswerKeeper {
  /** Passes the shared work through and remembers what the question was understood to be. */
  watch: (shared: Shared) => Shared;
  answered: (shelf: AnswerRecord["shelf"], json: string) => void;
  failed: (shelf: AnswerRecord["shelf"], status: number, code: unknown) => void;
  /** Everything was sent. Without it nothing is kept. */
  close: () => void;
}

const NOTHING_KEPT: AnswerKeeper = {
  watch: (shared) => shared,
  answered: () => undefined,
  failed: () => undefined,
  close: () => undefined,
};

/** The chosen filters by name; an id stays an id when the answer does not name it. */
export function filterNames(choice: FilterChoice, options: AdvancedFilters | undefined): Record<string, string[]> {
  const chosen = FILTER_GROUPS.filter((group) => choice[group].length > 0);
  return Object.fromEntries(chosen.map((group) => [
    group, choice[group].map((id) => options?.[group].find((option) => option.id === id)?.name ?? id),
  ]));
}

async function topicsOf(read: Understanding | null, tags: () => Promise<Tag[]>): Promise<KeptTopic[]> {
  const ids = read ? [...read.understandingTags, ...read.practiceTags] : [];
  if (ids.length === 0) return [];
  const names = new Map((await tags().catch(() => [])).map((tag) => [tag.id, tag]));
  return ids.map((id) => names.get(id)).filter((tag) => tag !== undefined).map(({ name, side }) => ({ name, side }));
}

/** Call it before the answer begins. `filters` is null for a question asked in the box. */
export function answerKeeper(asked: {
  headers: Headers;
  requestId: string;
  rawQuery: string | null;
  filters: FilterChoice | null;
  tags: () => Promise<Tag[]>;
}): AnswerKeeper {
  const words = (asked.rawQuery ?? "").trim();
  if (!words || !mayKeep(asked.headers)) return NOTHING_KEPT;

  const began = performance.now();
  const outcomes: Outcome[] = [];
  /** What each question was understood to be: the message, or the questions it holds. */
  const reading = new Map<string, Promise<Understanding>>();
  let close = () => undefined as void;
  const closed = new Promise<void>((resolve) => { close = resolve; });

  afterResponse(async () => {
    await closed;
    if (outcomes.length === 0) return;
    /** `searched` is the question as it was searched; for one of several it may be a completed form of the words. */
    const keep = async (
      id: string, question: string, searched: string, answer: StoredAnswer | null, outcome: Omit<Outcome, "json">,
    ): Promise<void> => {
      const read = (await reading.get(searched)?.catch(() => null)) ?? null;
      await save({
        what: "answer",
        id,
        words: question,
        corrected: read?.corrected ?? (searched === question ? null : searched),
        topics: await topicsOf(read, asked.tags),
        filters: asked.filters && filterNames(asked.filters, answer?.filters),
        ...outcome,
        state: answer?.degraded ? "missing" : outcome.state,
        answer,
      });
    };
    for (const { json, ...outcome } of outcomes) {
      const answer = json === null ? null : (JSON.parse(json) as StoredAnswer | SeveralAnswers<StoredAnswer>);
      if (!answer || !("several" in answer)) {
        await keep(asked.requestId, words, words, answer, outcome);
        continue;
      }
      for (const one of answer.several) {
        await keep(
          one.requestId, one.words, one.question, one.answer,
          one.answer ? outcome : { ...outcome, state: "failed", code: one.code ?? "unknown" },
        );
      }
    }
  });

  const note = (outcome: Omit<Outcome, "ms">) => { outcomes.push({ ...outcome, ms: Math.round(performance.now() - began) }); };
  return {
    watch: (shared) => ({
      ...shared,
      understand: (input) => {
        const work = shared.understand(input);
        reading.set(input.question, work);
        return work;
      },
    }),
    answered: (shelf, json) => note({ shelf, state: "ok", code: null, json }),
    failed: (shelf, status, code) => {
      // A question that was refused (too long) was never asked.
      if (status >= 500) note({ shelf, state: "failed", code: typeof code === "string" ? code : "unknown", json: null });
    },
    close,
  };
}
