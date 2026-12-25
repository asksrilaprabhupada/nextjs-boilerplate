import type { DegradedSource } from "@/app/lib/types/01-search";

function friendlyList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  // "Search by meaning and search by words": only the first keeps its capital.
  const rest = names.slice(1).map((name) => name[0].toLowerCase() + name.slice(1));
  if (rest.length === 1) return `${names[0]} and ${rest[0]}`;
  return `${[names[0], ...rest.slice(0, -1)].join(", ")}, and ${rest[rest.length - 1]}`;
}

/**
 * The one line a devotee reads when the ranking did not complete.
 *
 * It says what is actually true: the library WAS searched, every passage is
 * real, and only the ordering is missing. Saying "this answer is incomplete"
 * here would be false — nothing was left out — and saying nothing at all is
 * how an unranked page passed for a ranked one.
 */
export const RANKING_UNAVAILABLE_MESSAGE =
  "The library search completed, but final relevance ranking was temporarily unavailable. "
  + "You may retry for the best ordering.";

/**
 * Stable public copy: no internal source, provider, code or error can enter it.
 *
 * "Search by topic" alone is no reason to alarm anybody. It only adds passages
 * to what the visitor's own words already found, so its absence is told in the
 * quiet line under the answer (07-search-report.tsx), with the cause.
 */
export function incompleteSearchWarning(
  sources: readonly DegradedSource[],
  degraded = false,
  rankingUnavailable = false,
): string {
  const own = sources.filter((item) => item.source !== "Search by topic");
  const unavailable = [...new Set((own.length > 0 ? sources : []).map((item) => item.source))];
  if (unavailable.length === 0) {
    // A failed ranking is named specifically. Only a degradation we cannot
    // name falls through to the general sentence.
    if (rankingUnavailable) return RANKING_UNAVAILABLE_MESSAGE;
    return degraded
      ? "Some search guidance was unavailable this time. This answer may be less complete. Please search again."
      : "";
  }

  const sourceLine =
    `${friendlyList(unavailable)} ${unavailable.length === 1 ? "was" : "were"} not available this time. `
    + "Every passage below is real, but some may be missing. Please search again.";
  // Both can fail at once, and each is a separate fact the reader needs.
  return rankingUnavailable ? `${sourceLine} ${RANKING_UNAVAILABLE_MESSAGE}` : sourceLine;
}

export default function IncompleteSearchWarning({
  sources,
  degraded = false,
  rankingUnavailable = false,
  onAgain,
  searching = false,
}: {
  sources: readonly DegradedSource[];
  /** Something failed that has no name of its own, and nothing could be shown because of it. */
  degraded?: boolean;
  rankingUnavailable?: boolean;
  /** Searches the same question anew; this answer stays until the new one is there. */
  onAgain?: () => void;
  searching?: boolean;
}) {
  const message = incompleteSearchWarning(sources, degraded, rankingUnavailable);
  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="font-body"
      style={{
        margin: "0 0 clamp(28px,5vh,42px)",
        padding: "16px 18px",
        border: "2px solid #C48B16",
        borderRadius: 12,
        background: "#FFF4CF",
        color: "#4D3505",
        fontSize: 15,
        fontWeight: 650,
        lineHeight: 1.55,
      }}
    >
      {message}
      {onAgain && (
        <button
          type="button"
          onClick={onAgain}
          disabled={searching}
          style={{
            display: "block",
            minHeight: 44,
            marginTop: 10,
            padding: "0 18px",
            border: "1px solid #C48B16",
            borderRadius: 9999,
            background: "#FFFBEE",
            color: "inherit",
            font: "inherit",
            cursor: searching ? "default" : "pointer",
          }}
        >
          {searching ? "Searching…" : "Search again"}
        </button>
      )}
    </div>
  );
}
