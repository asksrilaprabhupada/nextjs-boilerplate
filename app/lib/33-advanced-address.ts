/**
 * 33-advanced-address.ts — The address of an Advanced page, and back.
 *
 * The question and the chosen filters stand in the address (/advanced?q=…&by=…),
 * so that a reload, the Back button and a shared link show the same page. The
 * same names travel to /api/search. Ids only; the server drops unknown ones.
 */
import { placeInAddress, type QuestionPlace } from "@/app/lib/22-search-navigation";
import { FILTER_GROUPS, type FilterChoice } from "@/app/lib/types/02-advanced";

/** More than this in one filter was not chosen by hand. */
const MAX_PER_GROUP = 60;

const ID = /^[a-z0-9-]{1,80}$/;

export function readFilterChoice(params: URLSearchParams): FilterChoice {
  const choice = {} as FilterChoice;
  for (const group of FILTER_GROUPS) {
    choice[group] = [...new Set(params.getAll(group))].filter((id) => ID.test(id)).slice(0, MAX_PER_GROUP);
  }
  return choice;
}

/** `q=…&by=…&by=…`: the question first, then the filters in their fixed order. */
export function advancedParams(question: string, choice?: FilterChoice): URLSearchParams {
  const params = new URLSearchParams({ q: question.trim() });
  if (choice) {
    for (const group of FILTER_GROUPS) for (const id of choice[group]) params.append(group, id);
  }
  return params;
}

/** What /api/search is asked for this page. One place, so an answer prepared ahead is found again. */
export function advancedSearchParams(question: string, choice?: FilterChoice, { one }: Pick<QuestionPlace, "one"> = {}): string {
  return `${advancedParams(question, choice)}${placeInAddress({ one })}&shelf=acharyas`;
}

export function buildAdvancedHref(question: string, choice?: FilterChoice, place: QuestionPlace = {}): string {
  return `/advanced?${advancedParams(question, choice)}${placeInAddress(place)}`;
}
