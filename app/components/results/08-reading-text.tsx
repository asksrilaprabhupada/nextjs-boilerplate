/**
 * 08-reading-text.tsx — The words of a passage, set for reading
 *
 * Prints a text in the arrangement of app/lib/45-reading-form.ts: a verse in its
 * own lines, its translation and the name of its book under it, a cut sentence
 * whole again, the name of a speaker before his words. Every word comes from the
 * text itself, in its order; this file adds nothing but tags around them.
 *
 * With `queryTerms` the line closest to the question (47-closest-line.ts) gets
 * the light, in its own place. `folded` prints only the beginning of a long
 * passage, from that line on, in the same form as the whole.
 *
 * No state and no effect, so the server may print it as well as the browser.
 */
import { Fragment, type ReactNode } from "react";
import { cleanDisplayText, stripPurportBoilerplate } from "@/app/lib/09-purport-format";
import { FOLD_CUTOFF_CHARS } from "@/app/lib/10-passage-fold";
import { readingForm, type ReadingBlock, type Span } from "@/app/lib/45-reading-form";
import { closestLine, openingOf } from "@/app/lib/47-closest-line";

interface Props {
  /** Every word of this text is printed. */
  text: string;
  /** A talk: "Name:" at the start of a paragraph is a speaker. */
  talk?: boolean;
  /** An ācārya's book: its lines and paragraphs are those of the printed page (45-reading-form.ts). */
  linesKept?: boolean;
  /** The words of the question; without them no line is marked. */
  queryTerms?: readonly string[];
  folded?: boolean;
  /** Prints a run of words, for a page that puts links on the references in them. */
  words?: (words: string) => ReactNode;
}

/** A translation of more signs than this is not centred. */
const LONG_MEANING = 380;

/** What an answer prints of a text: without the closing line of a chapter's purports and stray spaces. */
export const answerWords = (stored: string): string => cleanDisplayText(stripPurportBoilerplate(stored)).trim();

/** Long enough to open with its beginning only. */
export const isLong = (text: string): boolean => text.length > FOLD_CUTOFF_CHARS;

const asTheyAre = (words: string): ReactNode => words;

/** "phala-" at the end of a printed line and "puṣpāṇi" on the next are one word. */
const cutInAWord = (text: string, end: number, start: number): boolean =>
  /\p{L}-$/u.test(text.slice(0, end)) && text.slice(end, start).includes("\n") && /^(?!(?:and|or)\b)\p{L}/u.test(text.slice(start, start + 4));

/** One line of a block, with its Sanskrit words in italics and the light on the closest line. */
function pieces(text: string, spans: Span[], terms: Span[], line: Span | null, print: (words: string) => ReactNode): ReactNode {
  const out: ReactNode[] = [];
  let lit: ReactNode[] = [];
  const flush = () => {
    if (lit.length) out.push(<mark key={`m${out.length}`} className="hl-sentence">{lit}</mark>);
    lit = [];
  };
  const put = (from: number, to: number, node: ReactNode) => {
    if (line && line.start <= from && line.end >= to) lit.push(node);
    else { flush(); out.push(node); }
  };
  spans.forEach((span, n) => {
    // Where the stored text cuts a sentence, one space joins it again; a word cut after its hyphen needs none.
    if (n > 0 && !cutInAWord(text, spans[n - 1].end, span.start)) put(spans[n - 1].end, span.start, <Fragment key={`s${span.start}`}>{" "}</Fragment>);
    const cuts = new Set([span.start, span.end]);
    for (const { start, end } of line ? [...terms, line] : terms) {
      for (const at of [start, end]) if (at > span.start && at < span.end) cuts.add(at);
    }
    const at = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i += 1) {
      const words = print(text.slice(at[i], at[i + 1]));
      const term = terms.some((t) => t.start <= at[i] && t.end >= at[i + 1]);
      put(at[i], at[i + 1], term ? <i key={at[i]} className="asp-term">{words}</i> : <Fragment key={at[i]}>{words}</Fragment>);
    }
  });
  flush();
  return out;
}

/** The verse of a verse card: Devanāgarī and transliteration, line by line as in the book. */
export function VerseItself({ sanskrit, transliteration }: { sanskrit?: string | null; transliteration?: string | null }) {
  const lines = (stored: string) => stored.split("\n").filter((line) => line.trim())
    .map((line, i) => <span key={i} className="asp-sloka-line">{i > 0 && " "}{line.trim()}</span>);
  if (!sanskrit?.trim() && !transliteration?.trim()) return null;
  return (
    <div className="asp-quoted asp-verse-itself">
      {sanskrit?.trim() && <p className="asp-deva" lang="sa">{lines(sanskrit)}</p>}
      {transliteration?.trim() && <p className="asp-sloka" lang="sa-Latn">{lines(transliteration)}</p>}
    </div>
  );
}

export default function ReadingText({ text, talk = false, linesKept = false, queryTerms, folded = false, words = asTheyAre }: Props) {
  const whole = readingForm(text, { talk, linesKept });
  const line = queryTerms?.length ? closestLine(text, whole, queryTerms) : null;
  const form = folded ? openingOf(text, whole, line) : whole;
  const lineOf = (spans: Span[]) => pieces(text, spans, form.terms, line, words);
  const speaker = (block: ReadingBlock) => block.speaker && (
    <span className="speaker-label">{text.slice(block.speaker.start, block.speaker.end)} </span>
  );
  const linesOf = (block: ReadingBlock) => block.lines.map((spans, i) => (
    <Fragment key={spans[0]?.start ?? i}>{i > 0 && (runsOn(block, i) ? " " : <br />)}{lineOf(spans)}</Fragment>
  ));
  /** The sentences of one translation run on; a numbered line begins a line of its own. */
  const runsOn = (block: ReadingBlock, i: number) => block.kind === "translation"
    && /[.?!]["”’')\]]*$/.test(text.slice(0, block.lines[i - 1][block.lines[i - 1].length - 1].end))
    && !/^[(\d]/.test(text.slice(block.lines[i][0].start));

  const out: ReactNode[] = [];
  for (let i = 0; i < form.blocks.length; i += 1) {
    const block = form.blocks[i];
    if (block.kind !== "verse") {
      out.push(block.kind === "prose"
        ? <p key={i} className="pp">{speaker(block)}{linesOf(block)}</p>
        : <p key={i} className="asp-read-note">{linesOf(block)}</p>);
      continue;
    }
    // A verse, and everything that belongs to it, stand together.
    const parts: ReactNode[] = [];
    let j = i;
    for (; j < form.blocks.length; j += 1) {
      const part = form.blocks[j];
      if (part.kind === "prose" || part.kind === "note" || (j > i && part.speaker)) break;
      if (part.kind === "verse" && j > i && form.blocks[j - 1].kind !== "verse") break;
      if (part.kind === "verse") {
        parts.push(
          <p key={j} className="asp-sloka" lang="sa-Latn" data-lines={part.lines.length}>
            {part.lines.map((spans, n) => <span key={spans[0].start} className="asp-sloka-line">{n > 0 && " "}{lineOf(spans)}</span>)}
          </p>,
        );
      } else if (part.kind === "translation") {
        const [first, last] = [part.lines[0][0], part.lines[part.lines.length - 1]];
        const long = last[last.length - 1].end - first.start > LONG_MEANING;
        parts.push(<p key={j} className="asp-sloka-meaning" data-long={long || undefined}>{linesOf(part)}</p>);
      }
      else parts.push(<p key={j} className="asp-sloka-source">{linesOf(part)}</p>);
    }
    if (block.speaker) out.push(<p key={`s${i}`} className="asp-speaker-alone">{speaker(block)}</p>);
    out.push(<div key={i} className="asp-quoted">{parts}</div>);
    i = j - 1;
  }
  return <>{out}</>;
}
