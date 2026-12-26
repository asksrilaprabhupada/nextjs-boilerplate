/**
 * several.ts — One message that holds several questions.
 *
 * "What is the soul? How should I chant?" searched as one question brings a mixed
 * list in which most of the best passages of each question are missing. So each
 * question is searched and judged on its own, all at the same moment, and gets
 * the same whole answer it would get if it had been asked alone.
 *
 * Which questions a message holds is found in split.ts. A message with one
 * question takes the same road as always and waits for nothing.
 */
import { SEARCH_CONFIG } from "@/app/lib/search-v2/config";
import { isSearchError } from "@/app/lib/search-v2/errors";
import type { PipelineInput } from "@/app/lib/search-v2/pipeline";
import type { SplitInput, MessagePart } from "@/app/lib/search-v2/split";
import type { SeveralAnswers } from "@/app/lib/types/01-search";

/** Stops the search of the whole message before anything is read or judged for it. */
class HoldsSeveral extends Error {}

type SharedInput = Required<Pick<PipelineInput, "understand">> & {
  split: (input: SplitInput) => Promise<MessagePart[]>;
};

/**
 * The answer to a message: one answer, or one for each of its questions.
 *
 * @param partIds a request id for each question, the same on both shelves
 * @param answer  searches one question and gives what the page receives
 */
export async function answerEach<T extends object>(
  { split, ...input }: PipelineInput & SharedInput,
  partIds: readonly string[],
  answer: (input: PipelineInput) => Promise<T>,
): Promise<T | SeveralAnswers<T>> {
  // The visitor's own words are searched at once, while the model still reads: most messages hold one question.
  const parts = split({ message: input.query, requestId: input.requestId });
  try {
    return await answer({
      ...input,
      understand: async (question) => {
        const reading = input.understand(question);
        if ((await parts).length > 1) throw new HoldsSeveral();
        return reading;
      },
    });
  } catch (err) {
    if (!(err instanceof HoldsSeveral)) throw err;
  }

  const found = await parts;
  const errors: unknown[] = [];
  const answered = found.slice(0, SEARCH_CONFIG.questionsAnswered);
  const several = await Promise.all(answered.map(async ({ words, question }, i) => {
    const requestId = partIds[i];
    try {
      const own = await answer({
        ...input,
        query: question,
        requestId,
        pool: SEARCH_CONFIG.poolOfPart,
        // The waiting screen follows the first question; the others run beside it.
        onStage: i === 0 ? input.onStage : undefined,
      });
      return { words, question, requestId, answer: own };
    } catch (err) {
      errors.push(err);
      const code = isSearchError(err) ? err.code : "internal_error";
      console.error(JSON.stringify({ level: "error", event: "search.question_failed", requestId, code }));
      return { words, question, requestId, answer: null, code };
    }
  }));
  if (errors.length === several.length) throw errors[0];
  return { query: input.query, several, later: found.slice(SEARCH_CONFIG.questionsAnswered).map(({ words }) => words) };
}
