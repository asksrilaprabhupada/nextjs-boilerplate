/**
 * config.ts — Every tunable number of the search, in one typed place.
 *
 * Starting values, to be measured against real questions and changed here.
 * Nothing in this file reads a secret.
 */

export const SEARCH_CONFIG = {
  /**
   * Fusion: a piece at place p of a list earns `weight / (rrfK + p)`, and what
   * several searches find adds up. 60 is the value the library's own test of
   * 131 questions was made with.
   */
  rrfK: 60,

  /**
   * What each list is worth. The visitor's own words lead; the corrected
   * question is a second reading of them; tags only bring pieces in and lift
   * them a little. No list can hide a piece that another one found.
   */
  weights: {
    meaning: 1.0,
    words: 1.0,
    correctedMeaning: 0.6,
    correctedWords: 0.6,
    tags: 0.5,
  },

  /** How many pieces each search brings back. */
  perLane: 100,

  /** How many of the joined list are read in full and judged by the reranker. */
  pool: 150,

  /**
   * A message may hold several questions (several.ts). So many are answered at
   * once; further ones are offered to be asked next. Each is judged from a pool of
   * its own: Cohere counts up to 100 passages as one search.
   */
  questionsAnswered: 4,
  questionsRead: 8,
  poolOfPart: 100,

  /** Tags the language model may pick on each side. */
  tagsPerSide: 5,

  /**
   * The help of the language model (a corrected spelling, the search by topic)
   * may go on until this long after the search began; then the answer is made
   * without it. It only adds, so nobody waits longer for it. When the model
   * itself was late, its searches still get `helpAtLeastMs`.
   */
  helpUntilMs: 2_800,
  helpAtLeastMs: 800,
} as const;

/** Names the search code in logs. */
export function searchPipelineVersion(): string {
  return "library-1";
}

/**
 * The model that corrects the question and picks tags. Never `NEXT_PUBLIC_*`.
 * It writes nothing a visitor reads.
 */
export function geminiQueryPlannerModel(): string {
  return process.env.GEMINI_QUERY_PLANNER_MODEL || "gemini-3.1-flash-lite";
}

/**
 * The model that finds the questions of a message (split.ts). An older and cheaper
 * one is enough for that and answers sooner (the owner, 26 December 2026). It is
 * not used for the tags: tested side by side, it picks worse ones. When Google
 * takes it away, every message is searched as one question until another stands here.
 */
export const SPLIT_MODEL = "gemini-2.5-flash-lite";

/*
 * The reranker's model is named beside the request that carries it
 * (COHERE_RERANK_MODEL in app/lib/08-cohere-rerank.ts), and the embedding model
 * in app/lib/03-embed.ts, so a log can never name a model the call did not use.
 */
