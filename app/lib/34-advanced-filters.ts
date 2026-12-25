/**
 * 34-advanced-filters.ts — The rules of the four Advanced filters.
 *
 * Used on both sides: the server keeps the search to what fits, and the page
 * offers only choices that lead somewhere. Within one filter several choices
 * mean "or"; between filters they mean "and".
 */
import {
  FILTER_GROUPS,
  type AdvancedFilters,
  type FilterChoice,
  type FilterFit,
  type FilterGroup,
} from "@/app/lib/types/02-advanced";

/** Does this text fit the filters? */
export function fitsChoice(fit: FilterFit, choice: FilterChoice): boolean {
  return (choice.by.length === 0 || fit.by.some((id) => choice.by.includes(id)))
    && (choice.book.length === 0 || choice.book.includes(fit.book))
    && (choice.scripture.length === 0 || choice.scripture.includes(fit.scripture))
    && (choice.kind.length === 0 || choice.kind.includes(fit.kind));
}

/** The options of one filter that still find something beside the other three. */
export function openOptions(filters: AdvancedFilters, choice: FilterChoice, group: FilterGroup): Set<string> {
  const others = { ...choice, [group]: [] };
  return new Set(filters.fits.filter((fit) => fitsChoice(fit, others)).flatMap((fit) => fit[group]));
}

export const isFiltered = (choice: FilterChoice): boolean => FILTER_GROUPS.some((g) => choice[g].length > 0);

export const sameChoice = (a: FilterChoice, b: FilterChoice): boolean =>
  FILTER_GROUPS.every((g) => a[g].length === b[g].length && a[g].every((id) => b[g].includes(id)));

/** One spelling for many: "Vishwanath" finds Viśvanātha, "Krishna" finds Kṛṣṇa. */
function fold(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/w/g, "v")
    .replace(/ri/g, "r")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Does a name fit what was typed? Every typed word must begin a word of the name. */
export function nameFits(name: string, typed: string): boolean {
  const words = fold(name).split(" ");
  return fold(typed).split(" ").every((part) => !part || words.some((word) => word.startsWith(part)));
}
