/**
 * 24-search-progress.ts — Neutral progress labels shared by SSE and fallback UI.
 *
 * A recorded talk holds the words of guests too, so progress copy describes
 * evidence and passages without claiming whose words are present.
 */

export const SEARCH_PROGRESS_LABELS = {
  searching: "Searching his books, talks and letters…",
  reranking: "Selecting relevant passages…",
  weaving: "Arranging the evidence…",
  idle: "Preparing the evidence…",
} as const;
