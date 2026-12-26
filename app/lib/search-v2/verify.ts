/**
 * verify.ts — Every passage is read again and checked before it is sent.
 *
 * A piece's text is stored twice in the library: as the piece that is searched,
 * and as the paragraphs (or the verse) it was made from. Just before a page is
 * sent, every passage of the answer and of Dig Deeper is read afresh and its words
 * are compared with those source paragraphs. A passage that is not word for word the same is
 * not shown. The answer counts it (droppedBlocks) and the server log names it.
 *
 * The comparison forgives only what does not change a word: spaces, and the
 * shape of quotes and dashes (17-verbatim-validator.ts).
 */
import { normalizeVerbatim } from "@/app/lib/17-verbatim-validator";
import { readPieces, type Piece } from "@/app/lib/search-v2/library";
import { speakerOf } from "@/app/lib/search-v2/passage";
import type { RankedCandidate } from "@/app/lib/search-v2/rerank";
import type { RpcCapableClient } from "@/app/lib/search-v2/rpc";

export interface VerifiedPassage {
  candidate: RankedCandidate;
  /** The fresh row. Everything shown comes from here. */
  piece: Piece;
  /** The words of the passage. */
  text: string;
  /** The whole purport, for a verse card that has one. */
  purport: string | null;
}

export interface DroppedPassage {
  passageKey: string;
  reason: "not_found" | "changed" | "not_verbatim";
}

export interface VerifyResult {
  verified: VerifiedPassage[];
  dropped: DroppedPassage[];
}

/** What a piece writes before words whose speaker the library is not sure of. */
const SPEAKER_NOT_SURE = "(speaker not sure)";

/**
 * Is every part of the piece found word for word in its source?
 *
 * In a talk the piece writes each speaker's name before the words ("Devotee: …")
 * while the paragraph stores the name beside them. Such a part must stand in a
 * paragraph of that very speaker: the right words under a wrong name are wrong.
 */
export function isVerbatim(piece: Piece): boolean {
  const body = normalizeVerbatim(piece.body);
  if (!body) return false;
  // An ācārya's own rendering of a verse can stand in his commentary alone; then his paragraph is the source.
  if (piece.kind === "translation" && piece.translation) {
    return normalizeVerbatim(piece.translation).includes(body);
  }
  const paragraphs = piece.paragraphs ?? [];
  if (paragraphs.length === 0) return false;
  const source = paragraphs.map((p) => normalizeVerbatim(p.body)).join(" ");
  if (source.includes(body)) return true;

  return piece.body.split(/\n{2,}/).every((part) => {
    const words = normalizeVerbatim(part);
    return !words || source.includes(words) || paragraphs.some((p) => {
      const name = `${normalizeVerbatim(speakerOf(p) ?? SPEAKER_NOT_SURE)}: `;
      return words.startsWith(name) && normalizeVerbatim(p.body).includes(words.slice(name.length));
    });
  });
}

function purportText(piece: Piece): string | null {
  const text = (piece.purport ?? []).map((p) => p.body.trim()).filter(Boolean).join("\n\n");
  return text || null;
}

/** @throws SearchInfrastructureError when the fresh read itself fails. */
export async function readAndVerify(
  db: RpcCapableClient,
  chosen: RankedCandidate[],
  requestId: string,
): Promise<VerifyResult> {
  const verified: VerifiedPassage[] = [];
  const dropped: DroppedPassage[] = [];
  if (chosen.length === 0) return { verified, dropped };

  const fresh = await readPieces(db, chosen.map((c) => c.passage_key), true, {
    stage: "verifying",
    requestId,
  });
  for (const candidate of chosen) {
    const piece = fresh.get(candidate.passage_key);
    const reason: DroppedPassage["reason"] | null = !piece
      ? "not_found"
      : piece.body !== candidate.piece.body
        ? "changed"
        : isVerbatim(piece) ? null : "not_verbatim";
    if (reason || !piece) {
      dropped.push({ passageKey: candidate.passage_key, reason: reason ?? "not_found" });
      continue;
    }
    const isVerse = candidate.source_type === "verse";
    verified.push({
      candidate,
      piece,
      // A long translation is searched in parts; its card shows all of it.
      text: ((isVerse ? piece.translation : null) ?? piece.body).trim(),
      purport: isVerse ? purportText(piece) : null,
    });
  }
  if (dropped.length > 0) {
    console.error(JSON.stringify({ level: "error", event: "search.not_verbatim", requestId, dropped }));
  }
  return { verified, dropped };
}
