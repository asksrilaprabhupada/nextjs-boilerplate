/**
 * report.ts — How one search went, step by step.
 *
 * Made from the numbers the pipeline has anyway, and sent with every answer, so
 * that a slow or a missing step can be explained from the page itself: which
 * step, how long it took, and a short code for the cause. The page puts it into
 * plain words (app/lib/39-search-report.ts).
 */
import type { SearchTelemetry } from "@/app/lib/search-v2/pipeline";
import type { SearchReport, SearchStep, SearchStepKey } from "@/app/lib/types/01-search";

export function reportOf(telemetry: SearchTelemetry): SearchReport {
  const { found, laneDurationsMs: lanes, degradedStages, understandUsage } = telemetry;
  const tags = telemetry.understandingTags.length + telemetry.practiceTags.length;

  const step = (key: SearchStepKey, ms: number | undefined, count: number | null, missing?: string | null): SearchStep => ({
    step: key,
    state: missing ? "missing" : "done",
    ms: ms ?? null,
    count: missing ? null : count,
    ...(missing ? { reason: missing } : {}),
  });
  const notNeeded = (key: SearchStepKey): SearchStep => ({ step: key, state: "not_needed", ms: null, count: null });
  const lost = (source: string): string | undefined =>
    telemetry.failedLanes.find((lane) => lane.source === source)?.reason;
  const failed = (stage: string): string | undefined =>
    degradedStages.find((entry) => entry.stage === stage)?.code;

  const helped = understandUsage.attempts > 0 || telemetry.understandFailure !== null;
  const steps: (SearchStep | null)[] = [
    helped
      ? step("understanding", understandUsage.durationMs, tags, failed("understanding"))
      : notNeeded("understanding"),
    telemetry.namedVerses > 0
      ? step("verse", undefined, telemetry.namedPieces, failed("retrieval:named_verse"))
      : null,
    step("meaning", (lanes.embedding ?? 0) + (lanes.meaning ?? 0), found.meaning ?? 0, lost("Search by meaning")),
    step("words", lanes.words, found.words ?? 0, lost("Search by words")),
    telemetry.corrected
      ? step(
          "spelling",
          Math.max(lanes.meaning_corrected ?? 0, lanes.words_corrected ?? 0),
          (found.meaning_corrected ?? 0) + (found.words_corrected ?? 0),
          failed("retrieval:meaning_corrected") ?? failed("retrieval:words_corrected"),
        )
      : null,
    // Without the language model there are no topics to search for: its gap, told where a visitor looks for it.
    tags > 0
      ? step("topic", lanes.tags, found.tags ?? 0, lost("Search by topic"))
      : failed("understanding") ? step("topic", undefined, null, "no_topics") : notNeeded("topic"),
    telemetry.judged > 0 || failed("reranking")
      ? step("ranking", telemetry.stageDurationsMs.reranking, telemetry.judged, failed("reranking"))
      : notNeeded("ranking"),
    step("checking", telemetry.stageDurationsMs.verifying, telemetry.main + telemetry.additional, failed("verifying")),
  ];
  return {
    totalMs: telemetry.totalDurationMs,
    steps: steps.filter((entry) => entry !== null),
    ...(telemetry.reranked ? { ranking: { model: telemetry.models.reranker, billed: telemetry.rankingBilled } } : {}),
  };
}
