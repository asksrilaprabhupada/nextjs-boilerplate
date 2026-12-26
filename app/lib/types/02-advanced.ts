/**
 * 02-advanced.ts — Shared data contract of Advanced (server ↔ client)
 *
 * What `/api/search?shelf=acharyas` answers and what /advanced prints. The
 * previous ācāryas' books are a shelf of their own: this contract shares nothing
 * with the main answer's, so their words can never slip into the list of
 * Śrīla Prabhupāda's words.
 *
 * No field here is written by a language model.
 */
import type { DegradedSource, SearchReport } from "@/app/lib/types/01-search";

/** The four filters, in the order they stand on the page. */
export const FILTER_GROUPS = ["by", "book", "scripture", "kind"] as const;
export type FilterGroup = (typeof FILTER_GROUPS)[number];

/** The chosen ids of each filter. An empty list means: all. */
export type FilterChoice = Record<FilterGroup, string[]>;

export const NO_CHOICE: FilterChoice = { by: [], book: [], scripture: [], kind: [] };

export interface FilterOption {
  id: string;
  name: string;
}

export interface BookOption extends FilterOption {
  /** The name this book stands under in the list. */
  under: string;
}

/**
 * One kind of text of one book: which filters it fits. The page needs these to
 * offer only choices that lead somewhere, and Dig Deeper to sort what was found.
 */
export interface FilterFit {
  by: string[];
  book: string;
  scripture: string;
  kind: string;
}

export interface AdvancedFilters {
  by: FilterOption[];
  book: BookOption[];
  scripture: FilterOption[];
  kind: FilterOption[];
  fits: FilterFit[];
  /** Volumes on the shelf. */
  volumes: number;
}

/** One found part of a longer commentary, in reading order. */
export interface AdvancedPart {
  text: string;
  /** True when something in the book stands between this part and the one before. */
  gap: boolean;
}

export interface AdvancedPassage {
  id: string;
  /** Whose words these are: "Śrīla Jīva Gosvāmī", or "Writer not named". */
  acharya: string;
  /** "Commentary on " + *Title* + " 2.5.1". Only the title is set in italics. */
  place: { before: string; title: string; after: string };
  translator: string | null;
  /** What a reader must know before taking the words for the ācārya's own. */
  note: string;
  /** Short mark in the gold medal, and the number beside it when there is one. */
  medal: string;
  number: string | null;
  /** The best-judged words of this card. */
  text: string;
  /** Every found part of the same commentary, when there is more than one. */
  parts: AdvancedPart[];
  /** Other places on this shelf that carry the same words. */
  alsoIn: string[];
  url: string | null;
  /** "words": the link opens these very words; "book": the page of the book. */
  opens: "words" | "book" | null;
  /** Which filters it fits, for Dig Deeper. Missing in answers kept from before 26 December 2026. */
  fit?: FilterFit;
  /** The reranker's score of these words, on the same scale as on Śrīla Prabhupāda's side; null when there was none. */
  score?: number | null;
  /** The visitor named this verse, so it stands first whatever its score. */
  named?: true;
}

export interface AdvancedResults {
  query: string;
  passages: AdvancedPassage[];
  queryTerms: string[];
  filters: AdvancedFilters;
  /** The filters this answer was searched with; ids the shelf does not know are gone. */
  chosen: FilterChoice;
  droppedBlocks: number;
  requestId?: string;
  degraded: boolean;
  retrievalStatus: "complete" | "degraded";
  degradedSources: DegradedSource[];
  rankingUnavailable: boolean;
  /** How each step of this search went. Missing when nothing had to be searched. */
  report?: SearchReport;
}
