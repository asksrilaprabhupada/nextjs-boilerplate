/**
 * 39-search-report.ts — "How this search went", in plain words.
 *
 * Every answer carries a small report (app/lib/search-v2/report.ts): the steps of
 * the search, their times, and a short code when one is missing. This file says
 * it for people. Nothing here is hidden behind a log: whoever wonders why a
 * search was slow, or why a step was missing, opens one line under the answer.
 */
import type { SearchReport, SearchStep, SearchStepKey } from "@/app/lib/types/01-search";

const NAMES: Record<SearchStepKey, string> = {
  understanding: "Reading your question",
  verse: "Opening the verse you named",
  meaning: "Search by meaning",
  words: "Search by words",
  spelling: "Search with corrected spelling",
  topic: "Search by topic",
  ranking: "Choosing the best passages",
  checking: "Checking every word",
};

const many = (n: number, one: string, more = `${one}s`): string =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;

function doneText({ step, count }: SearchStep): string {
  const n = count ?? 0;
  switch (step) {
    case "understanding": return n > 0 ? `${many(n, "topic")} picked` : "no topic fits";
    case "verse": return n > 0 ? "found" : "not found in these books";
    case "ranking": return `${many(n, "passage")} compared`;
    case "checking": return `${many(n, "passage")} compared`;
    default: return `${many(n, "passage")} found`;
  }
}

/** The short codes of the server, by what they mean for the reader. */
const REASONS: readonly [codes: RegExp, text: string][] = [
  [/^(too_slow|timeout|embedding_too_slow)$/, "it took longer than allowed"],
  [/^no_topics$/, "no topics came from the step above"],
  [/^(no_api_key|embedding_key_missing|cohere_api_key_absent)$/, "its key is missing"],
  [/^embedding_http_40[13]$/, "its key was refused"],
  [/(^|_)(HTTP|http_)429$/, "too many questions at the same moment"],
  [/^57014$/, "the database stopped it after 10 seconds"],
  [/^(empty_body|invalid_json|schema_rejected)$/, "the answer could not be read"],
  [/^tag_list_missing$/, "the list of topics could not be read"],
  [/^(provider_error|embedding_|cohere_)/, "the service it asks had a fault"],
  [/^dropped_/, "no passage passed the check"],
  [/^(E[A-Z_]+|UND_ERR_[A-Z_]+|HTTP5\d\d)$/, "the library could not be reached"],
];

export function reasonText(code: string): string {
  return REASONS.find(([codes]) => codes.test(code))?.[1] ?? "it failed";
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

export interface ReportLine {
  key: SearchStepKey;
  state: SearchStep["state"];
  name: string;
  /** What came of it, or why it is missing. */
  text: string;
  time: string;
}

export function reportLines(report: SearchReport): ReportLine[] {
  return report.steps.map((step) => ({
    key: step.step,
    state: step.state,
    name: NAMES[step.step],
    text: step.state === "done"
      ? doneText(step)
      : step.state === "not_needed" ? "not needed" : `missing: ${reasonText(step.reason ?? "")} (${step.reason ?? "unknown"})`,
    time: step.ms === null || step.state === "not_needed" ? "" : seconds(step.ms),
  }));
}

/** The closed line: how long, and whether anything is missing. */
export function reportSummary(report: SearchReport): string {
  const missing = report.steps.filter((step) => step.state === "missing").length;
  return `${(report.totalMs / 1000).toFixed(1)} seconds, ${missing === 0 ? "nothing missing" : `${many(missing, "step")} missing`}`;
}

/** Without these steps a passage may really be missing, or stand in the wrong place. The others only add help. */
const OWN_STEPS: readonly SearchStepKey[] = ["verse", "meaning", "words", "ranking", "checking"];

/** What a missing step means for the reader, or "" when none is. */
export function reportMeaning(report: SearchReport): string {
  const missing = report.steps.filter((step) => step.state === "missing");
  if (missing.length === 0) return "";
  return missing.some((step) => OWN_STEPS.includes(step.step))
    ? "Every passage shown is real, but this answer may be less complete than usual."
    : "Your own words were searched in full. Only the extra help was missing.";
}

/** The whole report as text, to send to whoever looks after the website. */
const billedText = (billed: Record<string, number> | null): string => {
  const parts = Object.entries(billed ?? {}).map(([what, many]) => `${what} ${many}`);
  return parts.length > 0 ? `, billed: ${parts.join(", ")}` : "";
};

export function reportCopyText(report: SearchReport, question: string, requestId?: string): string {
  return [
    `How this search went: ${reportSummary(report)}`,
    `Question: ${question}`,
    ...reportLines(report).map(({ name, text, time }) => `- ${name}: ${text}${time ? `, ${time}` : ""}`),
    ...(report.ranking ? [`Ranked by ${report.ranking.model}${billedText(report.ranking.billed)}`] : []),
    ...(requestId ? [`Search number: ${requestId}`] : []),
  ].join("\n");
}
