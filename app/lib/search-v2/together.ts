/**
 * together.ts — One question, asked of both shelves in one go.
 *
 * Śrīla Prabhupāda's books and the previous ācāryas' books are two searches that
 * never mix. What comes before them is the same for both: finding out whether the
 * message holds several questions, reading each question (spelling and tags) and
 * turning it into a vector. That is done once here, and both searches wait for the
 * same answer.
 */
import { embedQueries } from "@/app/lib/03-embed";
import { SEARCH_CONFIG } from "@/app/lib/search-v2/config";
import { newRequestId } from "@/app/lib/search-v2/errors";
import type { PipelineInput } from "@/app/lib/search-v2/pipeline";
import { splitMessage, type MessagePart, type SplitInput } from "@/app/lib/search-v2/split";
import { understandQuestion, type UnderstandInput, type Understanding } from "@/app/lib/search-v2/understand";

type SharedWork = Required<Pick<PipelineInput, "understand" | "embed">> & {
  split: (input: SplitInput) => Promise<MessagePart[]>;
  /** Should the message hold several questions: the request id of each, the same on both shelves. */
  partIds: string[];
};

export function sharedWork(
  { tagRows, asOne = false }: Pick<UnderstandInput, "tagRows"> & {
    /** The visitor wants one answer to the whole message, whatever it holds. */
    asOne?: boolean;
  },
  // For tests.
  understand: SharedWork["understand"] = understandQuestion,
  embed: SharedWork["embed"] = embedQueries,
): SharedWork {
  let parts: Promise<MessagePart[]> | null = null;
  const read = new Map<string, Promise<Understanding>>();
  const vectors = new Map<string, Promise<number[][]>>();
  return {
    partIds: Array.from({ length: SEARCH_CONFIG.questionsAnswered }, newRequestId),
    split: (input) => (parts ??= asOne ? Promise.resolve([]) : splitMessage(input)),
    understand: (input) => {
      const known = read.get(input.question);
      if (known) return known;
      const work = understand({ ...input, tagRows });
      read.set(input.question, work);
      return work;
    },
    embed: (texts) => {
      const key = JSON.stringify(texts);
      const known = vectors.get(key);
      if (known) return known;
      const work = embed(texts);
      vectors.set(key, work);
      return work;
    },
  };
}
