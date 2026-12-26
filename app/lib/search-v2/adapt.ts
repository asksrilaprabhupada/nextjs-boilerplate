/**
 * adapt.ts — From the pipeline's answer to what the browser receives.
 *
 * TWO LISTS, WITH THE WORDS IN THEM. `passages` carries the best ones in the
 * reranker's order, `additional` every other one in the same order, for Dig
 * Deeper. Each has everything its card needs: words, label, place, link. The page
 * prints a list from first to last and looks nothing up.
 *
 * Every string here comes from the library or from a fixed table in passage.ts.
 * No model's output reaches this file.
 */
import { extractQueryTerms } from "@/app/lib/10-passage-fold";
import {
  contextNoticeOf,
  labelOf,
  linkOf,
  noteOf,
  placeOf,
  speakersOf,
  talkKind,
  writerName,
} from "@/app/lib/search-v2/passage";
import type { PipelineOutput } from "@/app/lib/search-v2/pipeline";
import type { Candidate } from "@/app/lib/search-v2/passage";
import type { Piece } from "@/app/lib/search-v2/library";
import type { VerifiedPassage } from "@/app/lib/search-v2/verify";
import type {
  PassageIdentity,
  SearchPassage,
  SearchResults,
} from "@/app/lib/types/01-search";

function identityOf(piece: Piece, candidate: Candidate): PassageIdentity {
  const isTalk = candidate.source_type === "lecture";
  const speakers = isTalk ? speakersOf(piece) : null;
  return {
    type: candidate.source_type,
    reference: candidate.reference,
    url: linkOf(piece),
    bookId: isTalk || candidate.source_type === "letter" ? null : piece.book_id,
    ...placeOf(piece),
    label: labelOf(piece),
    ...(isTalk ? { talk: talkKind(piece) } : {}),
    provenanceNote: noteOf(piece),
    speaker: speakers ? speakers.names.join(" · ") || null : writerName(piece.writer) || null,
    ...(speakers ? { speakerUnidentified: speakers.uncertain } : {}),
    recipient: candidate.recipient,
    date: candidate.occurred_on,
    location: candidate.location,
  };
}

export function toWirePassage(p: VerifiedPassage): SearchPassage {
  const { piece, candidate } = p;
  const isVerse = candidate.source_type === "verse";
  const purportWriter = writerName((piece.purport ?? []).find((x) => x.writer)?.writer);
  return {
    ...identityOf(piece, candidate),
    text: p.text,
    sanskrit: isVerse ? piece.sanskrit : null,
    transliteration: isVerse ? piece.transliteration : null,
    synonyms: isVerse ? piece.synonyms : null,
    purport: p.purport,
    purportLabel: p.purport ? ["Purport", purportWriter].filter(Boolean).join(" · ") : null,
    contextNotice: contextNoticeOf(piece),
    rerankScore: candidate.rerankScore,
    alsoAppearsIn: candidate.alternates.length,
    ...(candidate.pinned ? { named: true } : {}),
  };
}

export function adaptToSearchResults(query: string, out: PipelineOutput): SearchResults {
  const { telemetry } = out;
  const passages = out.passages.map(toWirePassage);
  const additional = out.additional.map(toWirePassage);
  return {
    query,
    passages,
    additional,
    additionalCount: additional.length,
    totalResults: passages.length + additional.length,
    queryTerms: extractQueryTerms(query),
    droppedBlocks: telemetry.notVerbatim,
    requestId: telemetry.requestId,
    degraded: telemetry.degradedStages.length > 0,
    retrievalStatus: telemetry.failedLanes.length > 0 ? "degraded" : "complete",
    degradedSources: telemetry.failedLanes,
    rankingUnavailable: telemetry.degradedStages.some((stage) => stage.stage === "reranking"),
    report: out.report,
  };
}
