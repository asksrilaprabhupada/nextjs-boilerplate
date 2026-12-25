/**
 * 23-passage-copy.ts — Pure copied-passage formatter.
 *
 * The visible label is not guaranteed to travel with clipboard text, so a
 * recorded-talk copy carries either the identified speaker or the explicit
 * unidentified-speaker notice. Passage words themselves are passed through
 * unchanged apart from the existing outer trim performed by the caller.
 */
import { transcriptAttributionLines } from "@/app/lib/21-transcript-attribution";
import type { AdvancedPassage } from "@/app/lib/types/02-advanced";

export interface PassageCopyInput {
  type: "verse" | "purport" | "book" | "lecture" | "letter";
  text: string;
  speaker: string | null;
  speakerUnidentified?: boolean;
  citation: string;
  url: string | null;
}

export function buildPassageCopyText(input: PassageCopyInput): string {
  const attribution = input.type === "lecture"
    ? transcriptAttributionLines(
        input.speaker,
        input.speakerUnidentified ?? !input.speaker,
      )
    : [];
  const reference = `— ${input.citation}${input.url ? `\n${input.url}` : ""}`;
  return [...attribution, `"${input.text}"`, reference].filter(Boolean).join("\n\n");
}

/** The words of an ācārya, with who wrote them, where they stand and who translated them. */
export function buildAcharyaCopyText(passage: AdvancedPassage, words: string): string {
  const { acharya, place, translator, note, url } = passage;
  const from = `${acharya}, ${place.before && place.before[0].toLowerCase() + place.before.slice(1)}${place.title}${place.after}`;
  const reference = `— ${from}.${translator ? ` Translated by ${translator}.` : ""}${note ? ` ${note}` : ""}`;
  return [`"${words.trim()}"`, url ? `${reference}\n${url}` : reference].join("\n\n");
}
