/**
 * 45-reading-form.ts — How the words of a passage are arranged for reading.
 *
 * NOT ONE WORD IS CHANGED. This file only says which words stand together: this
 * is a verse and these are its lines, this is the translation under it, this is
 * where the verse comes from, this sentence was cut in two in the stored text
 * and is one sentence again. Everything it returns is a pair of positions in the
 * very text it was given, so it cannot add, drop, reorder or respell a word.
 * `keepsEveryWord` proves that for each passage before it is shown; if it ever
 * failed, the passage would be printed in its plain paragraphs instead.
 *
 * How a verse is known. Every word gets points for looking like Sanskrit or
 * Bengali (accents, endings) or like English (the common English words of the
 * library, 46-english-words.ts), and the passage is divided where the points
 * say so most clearly. A few Sanskrit words inside an English sentence stay in
 * their sentence; only words that stand on their own become a verse.
 *
 * How the lines of a verse are known. The library keeps them for most of
 * Śrīla Prabhupāda's texts. Where they are lost, "|" ends a line, or else the
 * metre does: a śloka has four quarters of 8, 11, 12, 14 … syllables, and a
 * break is made only where every quarter ends together with a word. When the
 * syllables do not fit, no break is made. The ācāryas' books get the line ends
 * and paragraph ends of their printed pages (`linesKept`): there a line that is
 * stored as one line is one line, and only a whole verse in a single line, which
 * no book prints, is still divided by its metre. Nothing has to be switched when
 * such books are repaired: the text itself shows whether its lines were kept.
 *
 * No React, no browser, no request: a pure function of the text.
 */
import { ENGLISH_WORDS } from "./46-english-words";
import { SPEAKER_LINE_RE } from "./21-transcript-attribution";

/** Positions in the text that was given: text.slice(start, end). */
export interface Span { start: number; end: number }

/** "note": what nobody taught, such as "[end]", a number that stood alone, or the address on a letter. */
export type BlockKind = "prose" | "verse" | "translation" | "source" | "note";

export interface ReadingBlock {
  kind: BlockKind;
  /** Lines from top to bottom. The spans of one line follow each other with a space. */
  lines: Span[][];
  /** "Śrīla Prabhupāda:" before the words of a talk. */
  speaker?: Span;
}

export interface ReadingForm {
  blocks: ReadingBlock[];
  /** Sanskrit and Bengali words inside an English sentence, set in italics as in the printed books. */
  terms: Span[];
}

/* ── words ────────────────────────────────────────────────────────────────── */

const ACCENT = /[āīūṛṝḷḹṃṁḥṣṭḍṅñṇśĀĪŪṚṜḶṂṀḤṢṬḌṄÑṆŚ]/;
const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’‘-]*/gu;
/** English and Sanskrit both have these; alone they decide nothing. */
const EITHER = new Set("a an as at he me so to do no us am man hare sat go be we i o brahma ante sun yoga karma dharma bhakti guru mantra veda om deva maya rasa prema devi in is it on all but her his are cit dash mean gate".split(" "));
const SMALL_SANSKRIT = new Set("ca na hi tu te vai va sa eva api iti ye yo yat tat tad idam ei se ki yei sei tena yena mama tava kim atha iva hy ity apy yadi yah sah nahi nava jaya namo kare kari haya bale kahe prabhu".split(" "));
const ENGLISH_ENDING = /(?:ing|tion|sion|ness|ment|ity|ous|ful|less|ists?|isms?|able|ible|ward|wards|self|selves|ship|hood)$/;

/** Above zero: looks like Sanskrit or Bengali. Below zero: looks like English. */
function points(word: string): number {
  const plain = word.replace(/[’‘]/g, "'").replace(/^'+|'+$/g, "");
  const low = plain.toLowerCase();
  const accent = ACCENT.test(plain);
  const capital = /^\p{Lu}/u.test(plain);
  if (!accent) {
    if (/(?:'s|n't|'re|'ll|'ve|s')$/.test(low)) return -2.5;
    if (EITHER.has(low)) return -0.2;
    if (SMALL_SANSKRIT.has(low)) return capital ? 0 : 1.6;
    if (ENGLISH_WORDS.has(low)) return -2.4;
    const parts = low.split("-").filter(Boolean);
    if (parts.length > 1 && parts.every((part) => ENGLISH_WORDS.has(part))) return -2;
    // "wish-fulfilling" and "mad-bhakta" both hold an English word.
    if (parts.length > 1 && parts.some((part) => ENGLISH_WORDS.has(part))) return -0.3;
    if (low.length > 5 && ENGLISH_ENDING.test(low)) return -1.6;
    return capital ? -0.6 : 0.8;
  }
  if (/'s$/.test(low)) return -1.5;
  if (capital) return -0.2;
  // "sannyāsīs", "āśramas": English plurals of Sanskrit words, unless the whole line is Sanskrit.
  if (/[aāiīuū]s$/.test(low)) return 0.6;
  return 2.2;
}

const SWITCH = 4;

interface Word extends Span { points: number; sanskrit: boolean }

/** Divides one paragraph into runs of Sanskrit and English: the division with the most points. */
function readWords(text: string, from: number, to: number): Word[] {
  const words: Word[] = [];
  const part = text.slice(from, to);
  for (const m of part.matchAll(WORD)) {
    words.push({ start: from + m.index, end: from + m.index + m[0].length, points: points(m[0]), sanskrit: false });
  }
  if (!words.length) return words;
  const came: [number, number][] = [];
  let english = -words[0].points;
  let sanskrit = words[0].points;
  for (let i = 1; i < words.length; i += 1) {
    const between = text.slice(words[i - 1].end, words[i].start);
    const line = between.includes("\n") ? 2.5 : 0;
    const stop = /[.?!:;|)\]”"—–]/.test(between) ? 1.5 : 0;
    const colon = /:/.test(between) ? 1 : 0;
    const capital = /^\p{Lu}/u.test(text.slice(words[i].start, words[i].start + 1)) ? 1.5 : 0;
    const open = /[“"(\[]$/.test(between) ? 1 : 0;
    const intoSanskrit = Math.max(0.5, SWITCH - line - stop - colon - open);
    const intoEnglish = Math.max(0.5, SWITCH - line - stop - capital - open);
    const p = words[i].points;
    const e = Math.max(english, sanskrit - intoEnglish);
    const s = Math.max(sanskrit, english - intoSanskrit);
    came.push([english >= sanskrit - intoEnglish ? 0 : 1, sanskrit >= english - intoSanskrit ? 1 : 0]);
    english = e - p;
    sanskrit = s + p;
  }
  let state = sanskrit > english ? 1 : 0;
  for (let i = words.length - 1; i >= 0; i -= 1) {
    words[i].sanskrit = state === 1;
    if (i > 0) state = came[i - 1][state];
  }
  return words;
}

/* ── verses ───────────────────────────────────────────────────────────────── */

const VOWEL = /ai|au|[aāiīuūṛṝḷḹeo]/gi;
const syllables = (words: string): number => (words.match(VOWEL) ?? []).length;

/** Whole pieces between spaces, so that a sign always stays with its word. */
function chunksIn(text: string, from: number, to: number): Span[] {
  return [...text.slice(from, to).matchAll(/\S+/g)].map((m) => ({ start: from + m.index, end: from + m.index + m[0].length }));
}

/** The quarters of the metres that the books quote. */
const QUARTERS = [8, 11, 12, 13, 14, 15, 17, 19, 21];

/** Lines found by the metre, or null when the syllables do not fit or make fewer than `least` quarters. */
function linesByMetre(text: string, chunks: Span[], least: number): Span[][] | null {
  const counts = chunks.map((c) => syllables(text.slice(c.start, c.end)));
  const total = counts.reduce((a, b) => a + b, 0);
  let best: { lines: Span[][]; off: number } | null = null;
  for (const quarter of QUARTERS) {
    const many = Math.round(total / quarter);
    if (many < least || Math.abs(total - many * quarter) > Math.max(1, many / 4)) continue;
    // One śloka stands in its four quarters, a long quotation in half verses, as in print.
    const length = quarter === 8 && many > 4 ? 16 : quarter;
    const wanted = Math.round(total / length);
    if (wanted < 2 || (length !== 16 && wanted % 2)) continue;
    const lines: Span[][] = [];
    let begin = 0, sum = 0, off = 0;
    for (let i = 0; i < chunks.length && lines.length < wanted - 1; i += 1) {
      sum += counts[i];
      const here = Math.abs(sum - length);
      const next = i + 1 < chunks.length ? Math.abs(sum + counts[i + 1] - length) : Infinity;
      if (here <= next && here <= 1) {
        lines.push([{ start: chunks[begin].start, end: chunks[i].end }]);
        off += here;
        begin = i + 1;
        sum = 0;
      } else if (sum > length + 1) break;
    }
    if (lines.length !== wanted - 1 || begin >= chunks.length) continue;
    const last = counts.slice(begin).reduce((a, b) => a + b, 0);
    if (Math.abs(last - length) > 1) continue;
    off += Math.abs(last - length);
    lines.push([{ start: chunks[begin].start, end: chunks[chunks.length - 1].end }]);
    if (off > wanted / 2) continue;
    if (!best || off / lines.length < best.off) best = { lines, off: off / lines.length };
  }
  return best?.lines ?? null;
}

/** The lines of one verse: as stored, else by "|", else by the metre, else one line that may flow. */
function verseLines(text: string, from: number, to: number, linesKept: boolean): Span[][] {
  const stored = splitAt(text, from, to, /\n|\u2003/g);
  if (stored.length > 1) return stored.map((span) => [span]);
  const chunks = chunksIn(text, from, to);
  const barred: Span[][] = [];
  let begin = 0;
  chunks.forEach((c, i) => {
    const bar = /[|।॥]\S*$/.test(text.slice(c.start, c.end));
    const nextIsBar = i + 1 < chunks.length && /^[|।॥\d]+$/.test(text.slice(chunks[i + 1].start, chunks[i + 1].end));
    if ((bar && !nextIsBar) || i === chunks.length - 1) {
      barred.push([{ start: chunks[begin].start, end: c.end }]);
      begin = i + 1;
    }
  });
  if (barred.length > 1) return barred;
  return linesByMetre(text, chunks, linesKept ? 4 : 2) ?? [[{ start: from, end: to }]];
}

/** The parts between separators, without the spaces around them. */
function splitAt(text: string, from: number, to: number, separator: RegExp): Span[] {
  const spans: Span[] = [];
  let begin = from;
  const push = (end: number) => {
    const raw = text.slice(begin, end);
    const lead = raw.length - raw.trimStart().length;
    const kept = raw.trim();
    if (kept) spans.push({ start: begin + lead, end: begin + lead + kept.length });
  };
  for (const m of text.slice(from, to).matchAll(separator)) {
    push(from + m.index);
    begin = from + m.index + m[0].length;
  }
  push(to);
  return spans;
}

/* ── one paragraph ────────────────────────────────────────────────────────── */

interface Part extends Span { verse: boolean }

const ENDS_SENTENCE = /[.?!:;,—–…”"’)\]|\d]\s*$/;

/** Cuts the verses out of one paragraph. A Sanskrit phrase inside a sentence stays there. */
function partsOf(text: string, paragraph: Span, phrases: Span[]): Part[] {
  const words = readWords(text, paragraph.start, paragraph.end);
  const chunks = chunksIn(text, paragraph.start, paragraph.end);
  const parts: Part[] = [];
  let done = paragraph.start;
  for (let i = 0; i < words.length;) {
    if (!words[i].sanskrit) { i += 1; continue; }
    let j = i;
    while (j + 1 < words.length && words[j + 1].sanskrit) j += 1;
    // "in the Bhagavad-gītā: dehino 'smin yathā dehe": the name before the verse belongs to the sentence.
    let begin = i;
    for (let k = i; k < j && k < i + 7 && /^\p{Lu}/u.test(text.slice(words[k].start, words[k].end)); k += 1) {
      if (/[:.\d]/.test(text.slice(words[k].end, words[k + 1].start))) begin = k + 1;
    }
    // "… Kṛṣṇa recommends, tad viddhi praṇipātena …": the end of the sentence before the verse belongs to that sentence.
    if (!ENDS_SENTENCE.test(text.slice(paragraph.start, words[begin].start)) && words[begin].start > paragraph.start) {
      for (let k = begin; k < begin + 3 && k + 4 <= j; k += 1) {
        const between = text.slice(words[k].end, words[k + 1].start);
        const accents = words.slice(begin, k + 1).some((w) => ACCENT.test(text.slice(w.start, w.end)));
        if (/[.?!:)\]”"]/.test(between) || (!accents && /[,;]/.test(between))) { begin = k + 1; break; }
      }
    }
    // "… na muhyati [Bg 2.13]": the name of the book after it is not a part of it.
    for (let k = begin + 1; k <= j; k += 1) {
      if (/[(\[]$/.test(text.slice(words[k - 1].end, words[k].start)) && /^[^)\]]{0,60}(?:\d|\p{Lu})/u.test(text.slice(words[k].start, words[k].start + 60))) { j = k - 1; break; }
    }
    const run = words.slice(begin, j + 1);
    const first = chunks.findIndex((c) => c.end > run[0].start);
    let last = chunks.findIndex((c) => c.end >= run[run.length - 1].end);
    while (last + 1 < chunks.length && /^[|।॥\d.]+$/.test(text.slice(chunks[last + 1].start, chunks[last + 1].end))) last += 1;
    const span = { start: chunks[first].start, end: chunks[last].end };
    if (standsAlone(text, paragraph, span, run, words[begin - 1], words[j + 1])) {
      if (span.start > done) parts.push({ start: done, end: chunks[first - 1].end, verse: false });
      parts.push({ ...span, verse: true });
      done = last + 1 < chunks.length ? chunks[last + 1].start : paragraph.end;
    } else {
      phrases.push({ start: run[0].start, end: run[run.length - 1].end });
    }
    i = j + 1;
  }
  if (done < paragraph.end) parts.push({ start: done, end: paragraph.end, verse: false });
  return parts;
}

/** A verse stands on its own: nothing of an English sentence runs into it or out of it. */
function standsAlone(text: string, paragraph: Span, span: Span, run: Word[], before?: Word, after?: Word): boolean {
  // A sign that joins it to an English word ("vapuṣā—in one body") keeps it in the sentence.
  if ((before && before.end > span.start) || (after && after.start < span.end)) return false;
  const words = text.slice(span.start, span.end);
  const accents = run.filter((w) => ACCENT.test(text.slice(w.start, w.end))).length;
  const count = syllables(words);
  const whole = span.start === paragraph.start && span.end === paragraph.end;
  if (accents < (whole ? 1 : 2) || count < 8 || run.length < (whole ? 2 : 4)) return false;
  if (accents * 5 < run.length) return false;
  // "brāhmaṇa, kṣatriya, vaiśya, śūdra" is a list inside a sentence.
  const items = words.split(/[,;.]\s|\s(?:and|or)\s/).length;
  if (items >= 3 && run.length <= items * 1.6) return false;
  // "Jarā, jarā and vyādhi and mṛtyu" is an English sentence.
  if (run.filter((w) => w.points <= -2).length * 12 > run.length) return false;
  const left = text.slice(paragraph.start, span.start);
  const right = text.slice(span.end, paragraph.end).trimStart();
  const opens = !left.trim() || ENDS_SENTENCE.test(left);
  const closes = !right || /^[“"‘(\[\p{Lu}]/u.test(right);
  // Half a śloka or more may also be quoted without a stop before it: "The process is satataṁ kīrtayanto māṁ …"
  if (!closes || (!opens && count < 16)) return false;
  // "ekena vapuṣā: In one body": a phrase and its meaning, not a verse.
  return whole || count >= 14 || !/[:=]\s*$/.test(words);
}

/* ── what belongs to a verse ──────────────────────────────────────────────── */

const SCRIPTURE = /purāṇa|upaniṣad|sa[ṁṃ]hitā|gītā|bhāgavat|tantra|sūtra|smṛti|śruti|veda|āraṇyaka|mahābhārata|rāmāyaṇa|stotra|stava|yāmala|pañcarātra|caritāmṛta|sindhu|sandarbha|māhātmya|pāṇini|śikṣāṣṭaka|vilāsa|nīlamaṇi/i;
/** "(Viṣṇu Purāṇa)" or "[Bg. 18.66]". */
const CLOSED_SOURCE = /(?<=^|\s)[(\[]([^()\[\]]{2,90})[)\]][.,;]?(?=\s|$)/gu;
/** "SB 1.2.8", "CC Ādi 15.21" or "Viṣṇu Purāṇa" after the end of a sentence. */
const BARE_SOURCE = /(?<=[.?!”"|]\s+)(?:(?:SB|BG|Bg\.?|CC|Cc\.?|CB|BRS|Bs\.?|Śrīmad-Bhāgavatam|Bhagavad-gītā|Bhāgavatam)\s+(?:\p{Lu}[\p{L}-]*\s+)?\d+(?:[.,–-]\s?\d+)*(?=\.?\s+\p{Lu}|\.?$)|(?:\p{Lu}[\p{L}-]*\s+){1,3}\d+(?:\.\d+)+\.?$|(?:\p{Lu}[\p{L}-]*\s+){0,2}(?:Purāṇa|Upaniṣad|Tantra|Smṛti|\p{Lu}[\p{L}-]*(?:-sūtra|-saṁhitā|-gītā))\.?$)/gu;

/** The first place where these words name the book they are from; null when they name none. */
function sourceIn(text: string, from: number, to: number): Span | null {
  const words = text.slice(from, to);
  const found: Span[] = [];
  for (const m of words.matchAll(CLOSED_SOURCE)) {
    if (/\p{Lu}/u.test(m[1]) && (SCRIPTURE.test(m[1]) || /\d/.test(m[1]))) found.push({ start: from + m.index, end: from + m.index + m[0].length });
  }
  for (const m of words.matchAll(BARE_SOURCE)) found.push({ start: from + m.index, end: from + m.index + m[0].length });
  return found.sort((a, b) => a.start - b.start)[0] ?? null;
}

/** Words about a verse, not the words of a verse. */
const ABOUT = /^[“"]?(?:In this|In the|This (?:verse|is|means)|Here|The word|According|As (?:stated|it is)|It is (?:said|stated|also)|From this|When asked)\b/;

const LONGEST_TRANSLATION = 900;

/* ── a sentence that was cut in two ───────────────────────────────────────── */

/** Not `\b`: for it "ḍ" is no letter, and the end of "khaṇḍa" would be the English word "a". */
const NEEDS_MORE = /(?<![\p{L}\p{M}\p{N}'’-])(?:the|of|and|to|in|a|an|by|with|for|is|are|was|were|his|her|their|its|from|or|as|that|this|on|at|be|who|which)$/iu;
/** "Dear Friend," and "Your ever well-wisher," are short and end there; a sentence cut after a comma is long. */
const SHORT_LINE = 60;

/** True when the second paragraph goes on with the sentence of the first. `sure`: only when it begins in the middle of one. */
function goesOn(first: string, second: string, sure = false): boolean {
  if (/[.?!:;|…—–]["”’)\]]*$/.test(first)) return false;
  const next = second.replace(/^[“"‘'(\[]+/, "");
  if (/^\p{Ll}/u.test(next) && !/^\p{L}{1,3}[).]\s/u.test(next)) return true;
  // A line end inside a paragraph was made on purpose: "Your ever well-wisher," and the name under it.
  return !sure && /^\p{L}/u.test(next) && (NEEDS_MORE.test(first) || (first.endsWith(",") && first.length > SHORT_LINE));
}

/** The words next to a cut are English. A speaker of a Sanskrit play and a Sanskrit heading begin with a small letter too. */
const inEnglish = (words: string[]): boolean => words.reduce((sum, word) => sum + points(word), 0) < 0;
const englishGoesOn = (first: string, second: string): boolean => inEnglish((first.match(WORD) ?? []).slice(-8))
  && (NEEDS_MORE.test(first) || inEnglish((second.split(":")[0].match(WORD) ?? []).slice(0, 8)));

/* ── the whole passage ────────────────────────────────────────────────────── */

export interface ReadingOptions {
  /** The passage is a talk: "Name:" at the start of a paragraph is a speaker. */
  talk?: boolean;
  /** The library keeps the line ends and paragraph ends of the printed page: they are trusted, and little is guessed. */
  linesKept?: boolean;
}

/** Conversations printed in a book. Other words before a colon are a sentence there. */
const SPEAKER_IN_BOOK = /^(?:Śrīla Prabhupāda|Prabhupāda|Devotee|Disciple|Guest|Reporter|Student|Interviewer)(?: \(?\d\)?)?[ \t]*[:：](?=\s)/u;
const COUNTED = /^(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|First|Second|Third|Number)\b/;

export function readingForm(text: string, options: ReadingOptions = {}): ReadingForm {
  const blocks: ReadingBlock[] = [];
  const phrases: Span[] = [];
  const linesKept = options.linesKept === true;

  for (const paragraph of splitAt(text, 0, text.length, /\n[^\S\n]*\n\s*/g)) {
    let speaker: Span | undefined;
    let start = paragraph.start;
    {
      const name = text.slice(start, paragraph.end).match(options.talk ? SPEAKER_LINE_RE : SPEAKER_IN_BOOK);
      if (name && name[0].length <= 60 && !COUNTED.test(name[0]) && !/^\d/.test(text.slice(start + name[0].length))) {
        speaker = { start, end: start + name[0].length };
        start = speaker.end + (text.slice(speaker.end, paragraph.end).match(/^\s*/)?.[0].length ?? 0);
      }
    }
    if (start >= paragraph.end) { blocks.push({ kind: "prose", lines: [], speaker }); continue; }
    for (const part of partsOf(text, { start, end: paragraph.end }, phrases)) {
      const block: ReadingBlock = part.verse
        ? { kind: "verse", lines: verseLines(text, part.start, part.end, linesKept) }
        : { kind: "prose", lines: splitAt(text, part.start, part.end, /\n/g).map((span) => [span]) };
      if (speaker) { block.speaker = speaker; speaker = undefined; }
      blocks.push(block);
    }
  }
  const arranged = nameTheParts(text, noteTheRest(text, joinCut(text, blocks, linesKept)), options.talk === true);
  const form = { blocks: arranged, terms: termsIn(text, arranged, phrases) };
  return keepsEveryWord(text, form) ? form : { blocks: plainBlocks(text), terms: [] };
}

/** Sentences that were cut are whole again, and a verse stored line by line is one verse. */
function joinCut(text: string, blocks: ReadingBlock[], linesKept: boolean): ReadingBlock[] {
  const joined: ReadingBlock[] = [];
  const wordsOf = (line: Span[]) => line.map((s) => text.slice(s.start, s.end)).join(" ");
  // A verse with a line end of its own is whole; one that comes in separate paragraphs is not.
  const whole = ({ lines }: ReadingBlock) => linesKept
    && /\S[^\S\n]*\n[^\S\n]*\S/.test(text.slice(lines[0][0].start, lines[lines.length - 1].slice(-1)[0].end));
  for (const block of blocks) {
    if (block.kind === "prose") {
      const lines: Span[][] = [];
      for (const line of block.lines) {
        const last = lines[lines.length - 1];
        if (last && goesOn(wordsOf(last), wordsOf(line), true)) last.push(...line);
        else lines.push([...line]);
      }
      block.lines = lines;
    }
    const before = joined[joined.length - 1];
    if (before && !block.speaker && before.kind === block.kind && before.lines.length && block.lines.length) {
      const last = before.lines[before.lines.length - 1];
      const [first, second] = [wordsOf(last), wordsOf(block.lines[0])];
      if (block.kind === "prose" && goesOn(first, second, linesKept) && (!linesKept || englishGoesOn(first, second))) {
        last.push(...block.lines[0]);
        before.lines.push(...block.lines.slice(1));
        continue;
      }
      if (block.kind === "verse" && !whole(before) && !whole(block) && before.lines.length + block.lines.length <= 4 && !/\|\||॥/.test(first)) {
        before.lines.push(...block.lines);
        continue;
      }
    }
    joined.push(block);
  }
  return joined;
}

/**
 * Lines that carry no teaching: a tape's "[end]" and times, a lost number, the address at the foot of a letter.
 * "26 Second Avenue" is a line of an address; "26. rising up" is a point of a list.
 */
function noteTheRest(text: string, blocks: ReadingBlock[]): ReadingBlock[] {
  const wordsOf = (block: ReadingBlock) => block.lines.flat().map((s) => text.slice(s.start, s.end)).join(" ");
  const small = (block: ReadingBlock) => block.kind === "prose" && !block.speaker && block.lines.length === 1
    && /^(?:\[[^\]]{1,30}\]|\(?\d{1,3}[.)]?)$/.test(wordsOf(block));
  const address = (block: ReadingBlock) => block.kind === "prose" && !block.speaker && block.lines.length > 0
    && wordsOf(block).length < 48 && /^(?!\d{1,4}[.)\]]\s)[\p{Lu}\d]/u.test(wordsOf(block)) && !/[.?!:;”"][”"]?$/.test(wordsOf(block).replace(/\b(?:[A-Z]\.)+$/, ""));
  const out: ReadingBlock[] = [];
  for (let i = 0; i < blocks.length;) {
    let j = i;
    while (j < blocks.length && address(blocks[j])) j += 1;
    if (j - i >= 3) {
      out.push({ kind: "note", lines: blocks.slice(i, j).flatMap((block) => block.lines) });
      i = j;
    } else {
      out.push(small(blocks[i]) ? { ...blocks[i], kind: "note" } : blocks[i]);
      i += 1;
    }
  }
  return out;
}

/** After a verse: its translation and the book it is from, when the text itself shows them. */
function nameTheParts(text: string, blocks: ReadingBlock[], talk: boolean): ReadingBlock[] {
  const named: ReadingBlock[] = [];
  const wordsOf = (block: ReadingBlock) => block.lines.flat().map((s) => text.slice(s.start, s.end)).join(" ");
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const before = named[named.length - 1];
    if (block.kind === "verse") {
      const last = block.lines[block.lines.length - 1][0];
      const source = sourceIn(text, last.start, last.end);
      if (source && source.start > last.start && !text.slice(source.end, last.end).trim()) {
        named.push({ ...block, lines: [...block.lines.slice(0, -1), trimmed(text, [{ start: last.start, end: source.start }])] });
        named.push({ kind: "source", lines: [[source]] });
      } else named.push(block);
      continue;
    }
    const follows = before && !block.speaker && (before.kind === "verse" || (before.kind === "source" && named[named.length - 2]?.kind === "verse"));
    if (!follows || block.kind !== "prose" || !block.lines.length) { named.push(block); continue; }

    const [first, ...rest] = block.lines;
    const from = first[0].start;
    const to = first[first.length - 1].end;
    const whole = first.map((s) => text.slice(s.start, s.end)).join(" ");
    const goOnWith = (at: number) => {
      const lines = [trimmed(text, afterPosition(first, at)), ...rest].filter((line) => line.length);
      if (lines.length) named.push({ kind: "prose", lines });
    };

    // "[Bg. 18.66]" stands right under its verse.
    const source = first.map((s) => sourceIn(text, s.start, s.end)).find((found) => found) ?? null;
    if (source && source.start === from && before.kind === "verse") {
      named.push({ kind: "source", lines: [[source]] });
      const left = [trimmed(text, afterPosition(first, source.end)), ...rest].filter((line) => line.length);
      if (left.length) blocks.splice(i + 1, 0, { kind: "prose", lines: left });
      continue;
    }
    // A translation in quotation marks, or put in brackets by those who wrote the talk down.
    const quoted = whole.match(/^“[^”]+”[.,]?(?=\s|$)/) ?? whole.match(/^"[^"]+"[.,]?(?=\s|$)/) ?? whole.match(/^\[[^\]]{12,}\]$/);
    if (quoted && quoted[0].length > 12) {
      const cut = positionAfter(first, quoted[0].length);
      named.push({ kind: "translation", lines: [trimmed(text, cutAt(first, cut))] });
      const named2 = sourceIn(text, cut, to);
      if (named2 && !text.slice(cut, named2.start).trim()) {
        named.push({ kind: "source", lines: [[named2]] });
        goOnWith(named2.end);
      } else goOnWith(cut);
      continue;
    }
    if (/^Translation:/.test(whole)) { named.push({ ...block, kind: "translation" }); continue; }
    // In a talk he explains the verse in his own words, and the next verse is named in the same breath.
    if (talk || before.kind !== "verse") { named.push(block); continue; }
    // Words that end with the name of the book the verse is from.
    if (source && source.start > from && source.start - from <= LONGEST_TRANSLATION && !ABOUT.test(whole)) {
      named.push({ kind: "translation", lines: [trimmed(text, cutAt(first, source.start))] });
      named.push({ kind: "source", lines: [[source]] });
      goOnWith(source.end);
      continue;
    }
    // The same, when the book is named at the end of the next paragraph.
    const next = blocks[i + 1];
    if (!source && !rest.length && next?.kind === "prose" && !next.speaker && next.lines.length === 1 && next.lines[0].length === 1
      && !ABOUT.test(whole) && !ABOUT.test(wordsOf(next)) && !/:$/.test(whole) && whole.length + wordsOf(next).length <= LONGEST_TRANSLATION / 2) {
      const [line] = next.lines[0];
      const named2 = sourceIn(text, line.start, line.end);
      if (named2 && named2.start > line.start && !text.slice(named2.end, line.end).trim()) {
        named.push({ kind: "translation", lines: [first, trimmed(text, [{ start: line.start, end: named2.start }])] });
        named.push({ kind: "source", lines: [[named2]] });
        i += 1;
        continue;
      }
    }
    named.push(block);
  }
  return named;
}

/** The part of a line before a position. */
function cutAt(line: Span[], at: number): Span[] {
  return line.filter((s) => s.start < at).map((s) => ({ start: s.start, end: Math.min(s.end, at) }));
}
/** The part of a line from a position on. */
function afterPosition(line: Span[], at: number): Span[] {
  return line.filter((s) => s.end > at).map((s) => ({ start: Math.max(s.start, at), end: s.end }));
}
/** The place in the text after this many characters of a line whose spans are joined by one space. */
function positionAfter(line: Span[], length: number): number {
  let left = length;
  for (const span of line) {
    if (left <= span.end - span.start) return span.start + left;
    left -= span.end - span.start + 1;
  }
  return line[line.length - 1].end;
}
function trimmed(text: string, line: Span[]): Span[] {
  return line.flatMap(({ start, end }) => {
    const raw = text.slice(start, end);
    const kept = raw.trim();
    const lead = raw.length - raw.trimStart().length;
    return kept ? [{ start: start + lead, end: start + lead + kept.length }] : [];
  });
}

const ITALIC_TOO = /^(?:yoga|karma|dharma|bhakti|mantra|rasa|prema|guru)$/;

/** Lower-case words with accents, and short glosses such as "(param)": never names, which begin with a capital. */
function termsIn(text: string, blocks: ReadingBlock[], phrases: Span[]): Span[] {
  const inPhrase = (at: number) => phrases.some((p) => at >= p.start && at < p.end);
  const terms: Span[] = [];
  for (const block of blocks) {
    if (block.kind !== "prose" && block.kind !== "translation") continue;
    for (const line of block.lines) for (const { start, end } of line) {
      let open: (Span & { accent: boolean }) | null = null;
      // The capital letter that begins a sentence belongs to the Sanskrit phrase it begins.
      const first = (at: number) => {
        const capital = /(?:^|[.?!:]["”’']*\s+|^["“‘'(]+)(\p{Lu}[\p{L}\p{M}'’-]*)\s+$/u.exec(text.slice(start, at));
        return capital && ACCENT.test(capital[1]) ? at - capital[0].length + capital[0].indexOf(capital[1]) : at;
      };
      const close = () => {
        if (open?.accent) terms.push({ start: /\s/.test(text.slice(open.start, open.end)) ? first(open.start) : open.start, end: open.end });
        open = null;
      };
      for (const m of text.slice(start, end).matchAll(WORD)) {
        const at = start + m.index;
        const word = m[0].replace(/['’‘]+$/, "");
        const lower = /^\p{Ll}/u.test(word);
        const accent = lower && ACCENT.test(word) && !/['’]s$/.test(word);
        const gloss = lower && text[at - 1] === "(" && text[at + word.length] === ")" && points(word) > 0.5;
        const may = accent || gloss || (lower && (ITALIC_TOO.test(word) || (points(word) >= 0.8 && inPhrase(at))));
        if (open && (!may || /[^\s-]/.test(text.slice(open.end, at)))) close();
        if (!may) continue;
        if (open) open = { start: open.start, end: at + word.length, accent: open.accent || accent };
        else open = { start: at, end: at + word.length, accent: accent || gloss };
      }
      close();
    }
  }
  return terms;
}

/** Every paragraph as it is stored. */
function plainBlocks(text: string): ReadingBlock[] {
  return splitAt(text, 0, text.length, /\n/g).map((span) => ({ kind: "prose", lines: [[span]] }));
}

/**
 * The proof: put together again from top to bottom, the arranged words are the
 * stored words, sign for sign. Only spaces and line ends may differ.
 */
export function keepsEveryWord(text: string, { blocks }: Pick<ReadingForm, "blocks">): boolean {
  let at = 0;
  for (const { speaker, lines } of blocks) {
    for (const span of [...(speaker ? [speaker] : []), ...lines.flat()]) {
      if (span.start < at || span.end <= span.start || text.slice(at, span.start).trim()) return false;
      at = span.end;
    }
  }
  return !text.slice(at).trim();
}
