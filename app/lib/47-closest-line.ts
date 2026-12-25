/**
 * 47-closest-line.ts — Which line of a passage stands closest to the question.
 *
 * One sentence of a passage gets the light, so that a reader sees at once why
 * the passage is here. It is found by plain rules, without any request: the
 * words it shares with the question (rare ones count more, "surrendering" and
 * "surrender" are one word, "gṛhastha" and "householder" are one word), whether
 * it can stand alone, and whether it says something or only asks.
 *
 * Two things are never marked: a sentence that somebody else speaks in a talk
 * with Śrīla Prabhupāda, and a sentence that shares nothing with the question.
 * No mark is better than a wrong one.
 *
 * It returns positions in the text, so it cannot change a word.
 */
import { normalizeForMatch } from "./10-passage-fold";
import type { ReadingBlock, ReadingForm, Span } from "./45-reading-form";

export interface Sentence extends Span {
  /** Which block of the form it stands in. */
  block: number;
  /** Spoken by somebody other than Śrīla Prabhupāda. */
  other: boolean;
}

/** A stop that ends no sentence: "Dr. Patel", "[Bg. 18.66]", "A. C.", "i.e. this". */
const NO_END = /(?:^|[\s([“"])(?:Dr|Mr|Mrs|Ms|St|Bg|BG|Cc|CC|SB|Bs|Vol|Ch|vs|etc|cf|e\.g|i\.e|\p{Lu})\.$/u;

/** The sentences of the prose and the translations, whole also where the stored text cuts them. */
export function sentencesOf(text: string, { blocks }: Pick<ReadingForm, "blocks">): Sentence[] {
  const out: Sentence[] = [];
  let other = false;
  blocks.forEach((block, at) => {
    if (block.speaker) other = !/prabhup[āa]da/i.test(text.slice(block.speaker.start, block.speaker.end));
    if (block.kind !== "prose" && block.kind !== "translation") return;
    for (const line of block.lines) {
      let begin = -1;
      line.forEach((span, n) => {
        if (begin < 0) begin = span.start;
        for (const m of text.slice(span.start, span.end).matchAll(/[.?!।]+["'”’)\]]*(?=\s|$)/g)) {
          const end = span.start + m.index + m[0].length;
          const before = text.slice(begin, span.start + m.index + 1);
          // "No." is an answer; "No. 5" is a number.
          if (NO_END.test(before) || (/\bNo\.$/.test(before) && /^\s*\d/.test(text.slice(end, span.end)))) continue;
          if (end > begin) out.push({ start: begin, end, block: at, other });
          begin = end + (text.slice(end, span.end).match(/^\s*/)?.[0].length ?? 0);
        }
        if (n === line.length - 1 && begin < span.end) out.push({ start: begin, end: span.end, block: at, other });
        else if (begin >= span.end) begin = -1;
      });
    }
  });
  return out;
}

/** Words for one thing, in the two languages of the books. The first one stands for all. */
const SAME = [
  "death die dies died dying dead", "birth births born", "soul souls atma jiva", "householder householders household grhastha grhasthas grihastha grihasthas grhasta",
  "guru gurus", "chant chants chanting chanted japa kirtana", "love loves loving prema", "surrender saranagati prapatti", "anger angry krodha",
  "happiness happy joy joyful bliss ananda", "devotee devotees bhakta bhaktas", "devotion devotional bhakti", "mercy grace krpa", "humble humility humbleness meek",
  "wife wives woman women", "duty duties dharma", "fear fearful afraid", "eternal eternally nitya", "sin sins sinful papa",
].reduce((all, line) => {
  const [first, ...rest] = line.split(" ");
  for (const word of [first, ...rest]) all.set(word, first);
  return all;
}, new Map<string, string>());

function stem(word: string): string {
  const plain = normalizeForMatch(word);
  const same = SAME.get(plain);
  if (same) return same;
  const cut = plain.replace(/(?:ings?|edly|ed|es|s|ly|ness|ment|ance)$/, "");
  const short = (cut.length >= 4 ? cut : plain).replace(/(.)\1$/, "$1").replace(/e$/, "");
  return SAME.get(short) ?? short;
}

const wordsIn = (words: string): string[] => words.match(/[\p{L}\p{M}]+/gu) ?? [];

/** Such a beginning needs the sentence before it. */
const LEANS = /^["“'(]*(?:This|That|These|Those|He|She|It(?! is\b)|They|His|Her|Their|Such|And|But|So|Then|Therefore|Thus|Similarly|Otherwise|Oh|Yes|No)\b/;
/** Only says what comes next: "Now the actions of the householder are described." */
const ANNOUNCES = /^(?:Now|Next|Here|In this)\b.*\b(?:described?s?|explained?s?|mentioned|discussed|shown)\b|\b(?:is|are) (?:now )?(?:described|explained)\.$/;
/** What others think, told in order to answer it, must never look like the teaching. */
const OTHERS_THINK = /\b(?:[Ss]ome(?:one|body)?|[Mm]any|[Pp]eople|[Oo]thers|[Tt]hey|philosophers?|scientists?|rascals?|fools?|nonsense|Māyāvād\p{L}+)\b[^.]*\b(?:think|thinks|thinking|say|says|believe|believes|claim|claims|argue|argues|identify|identifying|imagine|imagines)\b/u;
const SMALL = new Set("this that these those there their them they with from have been being will what when where which your also only just very more must such into upon like then than were does".split(" "));
/** Says what something is, or what is to be done. */
const TEACHES = /\b(?:is|are|means|must|should|has to|have to|cannot|can only|only|always|never|best|duty|by)\b/;

const count = (words: string, sign: RegExp) => words.match(sign)?.length ?? 0;
const halfQuoted = (words: string): boolean => count(words, /"/g) % 2 === 1
  || count(words, /“/g) !== count(words, /”/g) || count(words, /\[/g) !== count(words, /\]/g);

export function closestLine(text: string, form: Pick<ReadingForm, "blocks">, queryTerms: readonly string[]): Span | null {
  const asked = new Set(queryTerms.map(stem).filter((t) => t.length > 2));
  if (!asked.size) return null;
  const sentences = sentencesOf(text, form).map((s) => {
    const words = text.slice(s.start, s.end);
    const list = wordsIn(words);
    const found = new Set(list.map(stem).filter((w) => asked.has(w)));
    // What it says besides the words of the question.
    const news = new Set(list.map(stem).filter((w) => w.length > 3 && !asked.has(w) && !SMALL.has(w))).size;
    return { ...s, words, count: list.length, found, news };
  });
  // A word that stands in nearly every sentence of this passage says little about one of them.
  const weight = (term: string) => 1 + Math.log(sentences.length / sentences.filter((s) => s.found.has(term)).length) / 5;
  let best: { start: number; end: number; score: number } | null = null;
  for (const s of sentences) {
    if (s.other || !s.found.size) continue;
    let score = [...s.found].reduce((sum, term) => sum + weight(term), 0);
    if (/\?["'”’)\]]*$/.test(s.words)) score -= 1.6;
    if (s.count < 9) score -= s.count < 6 ? 0.9 : 0.35;
    if (s.count > 60) score -= 0.4;
    if (s.news < 2) score -= 0.9;
    if (OTHERS_THINK.test(s.words)) score -= 0.8;
    if (ANNOUNCES.test(s.words)) score -= 0.8;
    if (/(?:\.\.\.|…)["'”’)\]]*$/.test(s.words)) score -= 0.4;
    // In a talk a translation in brackets was added by the editors; his own words come first.
    if (s.words.startsWith("[")) score -= 0.4;
    if (LEANS.test(s.words)) score -= 0.1;
    // A quotation that is only begun or only ended here is half a thought.
    if (halfQuoted(s.words)) score -= 0.3;
    if (TEACHES.test(s.words)) score += 0.3;
    if (score > 0.35 && (!best || score > best.score + 0.001)) best = { start: s.start, end: s.end, score };
  }
  return best && { start: best.start, end: best.end };
}

/** About three lines of a page. */
const OPENING_CHARS = 300;

/**
 * The beginning of a long passage that is folded: whole sentences from the
 * closest line on. A verse in it keeps its translation and its source.
 */
export function openingOf(text: string, { blocks, terms }: ReadingForm, line: Span | null): ReadingForm {
  const from = line?.start ?? 0;
  const sentences = sentencesOf(text, { blocks });
  const out: ReadingBlock[] = [];
  let length = 0;
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (block.kind === "note" || !block.lines.length) continue;
    const last = block.lines[block.lines.length - 1];
    if (last[last.length - 1].end <= from) continue;
    const belongs = out.length > 0 && (block.kind === "translation" || block.kind === "source");
    if (length >= OPENING_CHARS && !belongs) break;
    if (block.kind !== "prose") {
      out.push(block);
      length += last[last.length - 1].end - block.lines[0][0].start;
      continue;
    }
    let until = -1;
    for (const s of sentences) {
      if (s.block !== i || s.end <= from) continue;
      if (length >= OPENING_CHARS) break;
      until = s.end;
      length += s.end - s.start;
    }
    const lines = block.lines
      .map((spans) => spans.filter((s) => s.end > from && s.start < until).map((s) => ({ start: Math.max(s.start, from), end: Math.min(s.end, until) })))
      .filter((spans) => spans.length > 0);
    if (lines.length) out.push({ ...block, lines });
  }
  return { blocks: out, terms };
}
