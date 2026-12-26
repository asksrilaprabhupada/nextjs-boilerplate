/**
 * 01-search.ts — Shared search data contract (server ↔ client)
 *
 * The single source of truth for the /api/search response. The route and the
 * pages both import from here, so server and client can never drift. Also
 * defines the progress events of the streaming path (?stream=1).
 *
 * THE WORDS TRAVEL IN THE RESPONSE. `passages` carries every passage shown in
 * full with its actual text, in the reranker's order. The page prints the list
 * from first to last; nothing on the client looks anything up.
 *
 * No field here is written by a language model, but for one that is never shown: in
 * a message with several questions, `query` of each answer is the question made
 * complete for the search ("them" → "my rounds"). The page prints `words`.
 */

/** What a passage is, where it stands, who speaks. Computed once, on the server. */
export interface PassageIdentity {
  type: "verse" | "purport" | "book" | "lecture" | "letter";
  /** What a visitor may cite: "BG 2.13", a talk's title, a book with its chapter. */
  reference: string | null;
  /** The exact paragraph on its source page, when there is one. */
  url: string | null;

  /* ── the shelf (null for talks and letters) ── */
  /** The library's short name of the book: "bg", "nod". */
  bookId: string | null;
  book: string | null;
  /** Canto or līlā. */
  division: string | null;
  chapter: string | null;

  /* ── the attribution line ── */
  /** e.g. "Bhagavad-gītā 6.34 · Translation". */
  label: string;
  /** Talks only: "Lecture", "Conversation", "Morning walk" … Missing in answers kept from before 26 December 2026. */
  talk?: string;
  /** Whose words these are not, or that a speaker is not known. Often empty. */
  provenanceNote: string;

  /* ── who and when ── */
  /** The writer; for recorded talks, everyone who speaks, joined by " · ". */
  speaker: string | null;
  /** Talks only: some of the words have no certain speaker. */
  speakerUnidentified?: boolean;
  recipient: string | null;
  date: string | null;
  location: string | null;
}

/** One passage shown in full. */
export interface SearchPassage extends PassageIdentity {
  /** The stored words, checked against their source. */
  text: string;
  sanskrit: string | null;
  transliteration: string | null;
  synonyms: string | null;
  /** The verse's whole purport, on a verse card that has one. */
  purport: string | null;
  /** "Purport · Śrīla Prabhupāda", over the folded purport. */
  purportLabel: string | null;
  /** Framing the reader must see: a letter was written to one person. */
  contextNotice: string | null;
  /** The reranker's score; null when it was not available. */
  rerankScore: number | null;
  /** How many other places carry this same text. */
  alsoAppearsIn: number;
}

/** One line of Dig Deeper: found by this search, shown as a citation. */
export interface AdditionalSearchPassage extends PassageIdentity {
  /** One line, never cut mid-sentence (see search-v2/snippet.ts). */
  snippet: string;
  rerankScore: number | null;
}

export interface SearchResults {
  query: string;
  /** Shown in full, in the reranker's order. The page never re-sorts it. */
  passages: SearchPassage[];
  /** Every other passage this search found, as citations with snippets. */
  additional: AdditionalSearchPassage[];
  additionalCount: number;
  /** Set only when the list had to be shortened to fit the response limit. */
  additionalTruncated?: boolean;
  /** passages.length + additionalCount. */
  totalResults: number;
  queryTerms?: string[];
  /** Passages left out because their words did not match their source. This alone does not make an answer `degraded`. */
  droppedBlocks?: number;

  /* ── integrity ── */
  /** Correlates this response with the server log. Non-sensitive. */
  requestId?: string;
  /** True when any step of the search was missing or cut short. */
  degraded: boolean;
  /** "degraded" when one of the searches themselves could not be made. */
  retrievalStatus: "complete" | "degraded";
  degradedSources: DegradedSource[];
  /**
   * True when the passages could not be judged against the question. They are
   * real and complete; only their order is the searches' own.
   */
  rankingUnavailable?: boolean;
  /** How each step of this search went, for the line under the answer. */
  report?: SearchReport;
}

/** One question of a message that held several, with an answer of its own. */
export interface AnsweredQuestion<T> {
  /** The devotee's own words, exactly as they stand in the message. */
  words: string;
  /** The same question, complete by itself. It was searched for; the page never shows it. */
  question: string;
  requestId: string;
  /** The same answer as if it had been asked alone. Null when this search failed. */
  answer: T | null;
  /** Why it failed: a short fixed code. */
  code?: string;
}

/**
 * The answer to a message that holds several questions, on either shelf. The page
 * lists the questions in the order asked and opens one at a time.
 */
export interface SeveralAnswers<T> {
  /** The whole message. */
  query: string;
  several: AnsweredQuestion<T>[];
  /** Questions beyond the ones answered, in the devotee's own words, to be asked next. */
  later: string[];
}

/** Whether a message was answered question by question. */
export const holdsSeveral = <T extends object>(answer: T | SeveralAnswers<T>): answer is SeveralAnswers<T> => "several" in answer;

export type FriendlySearchLane =
  | "Search by meaning"
  | "Search by words"
  | "Search by topic";

/**
 * What the browser learns about a missing search. The page shows the name; the
 * reason is a short fixed code ("embedding_http_401", "57014") that lets us find
 * the fault from outside. Never a message, never a value.
 */
export interface DegradedSource {
  source: FriendlySearchLane;
  reason: string;
}

/**
 * The steps of a search, in the order they are told to a visitor. "verse" and
 * "spelling" are there only when a verse was named or a spelling corrected.
 */
export type SearchStepKey =
  | "understanding"
  | "verse"
  | "meaning"
  | "words"
  | "spelling"
  | "topic"
  | "ranking"
  | "checking";

export interface SearchStep {
  step: SearchStepKey;
  /** "not_needed": the step had nothing to do, and nothing went wrong. */
  state: "done" | "missing" | "not_needed";
  /** How long it took; null when it never began. */
  ms: number | null;
  /** Topics picked, passages found, passages judged, or passages shown. */
  count: number | null;
  /** Why it is missing: a short fixed code, never a message. */
  reason?: string;
}

/**
 * What happened in one search. It holds times, numbers and short codes: no
 * question, no value, no address. The page puts it into plain words
 * (app/lib/39-search-report.ts), so a missing step can be explained at once.
 */
export interface SearchReport {
  totalMs: number;
  steps: SearchStep[];
  /** Which model ordered the passages and what Cohere says it bills for it. Missing when nothing was ordered. */
  ranking?: { model: string; billed: Record<string, number> | null };
}

/* ── SSE stage events (?stream=1) ── */

export type SearchStageKey =
  | "understood"
  | "searching"
  | "reranking"
  | "verifying"
  | "weaving";

export interface SearchStageEvent {
  stage: SearchStageKey;
  /** Target percent for the loader bar at this stage. */
  pct: number;
  /** Human label shown while waiting — carries live counts when known. */
  label: string;
  /** Passages found so far, when they have been counted. */
  found?: number;
}
