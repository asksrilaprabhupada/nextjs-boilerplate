/**
 * 22-search-navigation.ts — Pure construction of internal search URLs.
 *
 * Every follow-up path uses this helper so internal search links share one
 * canonical URL shape: the question, and what the page shows of a message that
 * holds several questions.
 */

/** What a page shows of a message that may hold several questions. */
export interface QuestionPlace {
  /** The visitor wants the message answered as one question. */
  one?: boolean;
  /** Which of its questions is open, counted from 1. */
  part?: number;
}

/** `one` changes what is searched, `part` only what is shown. */
const asOne = (place: QuestionPlace): string => (place.one ? "&one=1" : "");
export const placeInAddress = (place: QuestionPlace): string =>
  `${asOne(place)}${place.part ? `&part=${place.part}` : ""}`;

export function buildSearchHref(question: string, place: QuestionPlace = {}): string {
  return `/search?q=${encodeURIComponent(question.trim())}${placeInAddress(place)}`;
}

/** What /api/search is asked for that page. One place, so an answer prepared ahead is found again. */
export function answerSearchParams(question: string, place: Pick<QuestionPlace, "one"> = {}): string {
  return `q=${encodeURIComponent(question.trim())}${asOne(place)}`;
}
