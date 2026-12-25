/**
 * together.ts — One question, asked of both shelves in one go.
 *
 * Śrīla Prabhupāda's books and the previous ācāryas' books are two searches that
 * never mix. What comes before them is the same for both: reading the question
 * (spelling and tags) and turning it into a vector. That is done once here, and
 * both searches wait for the same answer.
 */
import { embedQueries } from "@/app/lib/03-embed";
import type { PipelineInput } from "@/app/lib/search-v2/pipeline";
import { understandQuestion, type UnderstandInput, type Understanding } from "@/app/lib/search-v2/understand";

type SharedWork = Required<Pick<PipelineInput, "understand" | "embed">>;

export function sharedWork(
  { tagRows }: Pick<UnderstandInput, "tagRows">,
  // For tests.
  understand: SharedWork["understand"] = understandQuestion,
  embed: SharedWork["embed"] = embedQueries,
): SharedWork {
  let understanding: Promise<Understanding> | null = null;
  const vectors = new Map<string, Promise<number[][]>>();
  return {
    understand: (input) => (understanding ??= understand({ ...input, tagRows })),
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
