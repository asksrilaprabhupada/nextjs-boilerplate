/**
 * 22-search-navigation.ts — Pure construction of internal search URLs.
 *
 * Every follow-up path uses this helper so internal search links share one
 * canonical, question-only URL shape.
 */

export function buildSearchHref(question: string): string {
  return `/search?${answerSearchParams(question)}`;
}

/** What /api/search is asked for that page. One place, so an answer prepared ahead is found again. */
export function answerSearchParams(question: string): string {
  return `q=${encodeURIComponent(question.trim())}`;
}
