/**
 * passage.ts — What a piece of the library is called, and who is speaking.
 *
 * Every line of attribution on the page is made here, once, from the library's
 * own fields: the kind of text, its writer, its book, chapter and verse, the
 * talk's place and date, the letter's receiver, and the speaker stored with
 * each paragraph. Nothing is guessed. What the library does not know is left
 * out or said plainly ("Speaker not identified").
 *
 * WHOSE WORDS. "Śrīla Prabhupāda" stands on a passage only when the library
 * names him as its writer or as the speaker of its words. Anyone else is named,
 * and on his own shelf a note says that the words are not his.
 */
import { describe } from "@/app/lib/search-v2/acharyas";
import type { Piece, PieceParagraph } from "@/app/lib/search-v2/library";
import { UNIDENTIFIED_SPEAKER_NOTICE } from "@/app/lib/21-transcript-attribution";

export type PassageType = "verse" | "purport" | "book" | "lecture" | "letter";

export const PRABHUPADA = "Śrīla Prabhupāda";
const PRABHUPADA_IN_LIBRARY = "Srila Prabhupada";
const DISCIPLES_IN_LIBRARY = "Disciples of Srila Prabhupada";

export function passageType(piece: Pick<Piece, "kind">): PassageType {
  switch (piece.kind) {
    case "translation": return "verse";
    case "purport": return "purport";
    case "lecture":
    case "conversation": return "lecture";
    case "letter": return "letter";
    default: return "book";
  }
}

/** The writer's name as shown, or "" when the library has none. */
export function writerName(writer: string | null | undefined): string {
  const name = (writer || "").trim();
  if (!name || name === "not signed") return "";
  return name.replaceAll(PRABHUPADA_IN_LIBRARY, PRABHUPADA);
}

/** Said only where a reader would otherwise take the words for his. */
export function provenanceNote(
  piece: Pick<Piece, "collection" | "writer" | "has_prabhupada">,
): string {
  if (piece.collection !== "prabhupada" || piece.writer === PRABHUPADA_IN_LIBRARY) return "";
  if (piece.writer === DISCIPLES_IN_LIBRARY) {
    return "Completed by his disciples after his passing — not Śrīla Prabhupāda's own words";
  }
  const name = writerName(piece.writer);
  if (piece.has_prabhupada) {
    return name
      ? `Written by ${name}, with words of ${PRABHUPADA}`
      : `Not only ${PRABHUPADA}'s words`;
  }
  return name ? `Written by ${name} — not ${PRABHUPADA}'s words` : `Not ${PRABHUPADA}'s own words`;
}

/* ── speakers ─────────────────────────────────────────────────────────────── */

export interface Speakers {
  /** Everyone the library is sure of, in the order they speak. */
  names: string[];
  /** True when some spoken words have no certain speaker. */
  uncertain: boolean;
}

/** `speaker_from` values that mean: the library is not sure who speaks. */
const UNSURE = new Set(["unknown", "the two sites differ"]);

/**
 * How the transcripts print his name, misprints among them, without accents, spaces and signs. The library's
 * pieces were labelled by this same list. Digits stay: "Prabhupāda (4)" is somebody else.
 */
const HIS_PRINTED_NAMES = new Set(["prabhupada", "srilaprabhupada", "prahupada", "prabhuapda", "prabhupad", "pprabhupada"]);
const plainName = (name: string) => name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The paragraph's speaker as a reader sees it, or null when that is not sure.
 *
 * `by_prabhupada` says whose WORDS these are: it is false for a sound note such as "[japa]" printed under his name.
 * The name before the note is his all the same.
 */
export function speakerOf(
  p: Pick<PieceParagraph, "speaker" | "speaker_from" | "by_prabhupada">,
): string | null {
  const name = (p.speaker || "").trim();
  if (!name || UNSURE.has(p.speaker_from ?? "")) return null;
  return p.by_prabhupada || HIS_PRINTED_NAMES.has(plainName(name)) ? PRABHUPADA : name;
}

export function speakersOf(piece: Pick<Piece, "paragraphs">): Speakers {
  const names: string[] = [];
  let uncertain = false;
  for (const p of piece.paragraphs ?? []) {
    // Notes, recordings, references and headings are nobody's spoken words.
    if (p.role) continue;
    const name = speakerOf(p);
    if (!name) uncertain = true;
    else if (!names.includes(name)) names.push(name);
  }
  return { names, uncertain: uncertain || names.length === 0 };
}

/* ── where it stands ──────────────────────────────────────────────────────── */

/** Reading names; the full titles are long for a label line. */
const SHORT_TITLES: Record<string, string> = {
  bg: "Bhagavad-gītā",
  sb: "Śrīmad-Bhāgavatam",
  cc: "Caitanya-caritāmṛta",
};

const DIVISIONS: Record<string, string> = {
  adi: "Ādi-līlā",
  madhya: "Madhya-līlā",
  antya: "Antya-līlā",
};

function bookName(piece: Pick<Piece, "book_id" | "book_title">): string {
  return SHORT_TITLES[piece.book_id] ?? piece.book_title ?? "";
}

/** "BG 2.13" → "Bhagavad-gītā 2.13"; a reference that names its book stays. */
export function readableCite(piece: Pick<Piece, "cite" | "book_id" | "book_title">): string {
  const cite = (piece.cite || "").trim();
  const short = cite.match(/^[A-Z]{2,4}\s+(.+)$/);
  if (!short) return cite || bookName(piece);
  return `${bookName(piece)} ${short[1]}`;
}

export interface PassagePlace {
  /** Book title, as on its cover. Null for talks and letters. */
  book: string | null;
  /** Canto or līlā. */
  division: string | null;
  chapter: string | null;
}

export function placeOf(piece: Piece): PassagePlace {
  const type = passageType(piece);
  if (type === "lecture" || type === "letter") return { book: null, division: null, chapter: null };

  let division: string | null = null;
  if (piece.canto_id) {
    const own = piece.canto_id.split("/").pop() ?? "";
    division = DIVISIONS[own]
      ?? (/^\d+$/.test(own) && piece.book_id === "sb" ? `Canto ${own}` : null)
      ?? piece.canto_title
      ?? piece.canto_label;
  }
  const number = (piece.part_number || "").trim();
  const title = (piece.part_title || "").trim();
  let chapter: string | null = null;
  if (piece.chapter_id) {
    if (/^\d+$/.test(number)) {
      chapter = type === "book" && title ? `Chapter ${number}: ${title}` : `Chapter ${number}`;
    } else {
      chapter = title || (piece.part_label || "").trim() || null;
    }
  }
  return { book: piece.book_title, division, chapter };
}

function yearOf(date: string | null): string {
  return (date || "").match(/\b(1[89]\d\d|20\d\d)\b/)?.[1] ?? "";
}

/** What kind of recording it was, from the talk's own title and kind. */
export function talkKind(piece: Pick<Piece, "part_kind" | "part_title" | "kind">): string {
  const title = (piece.part_title || "").toLowerCase();
  if (piece.part_kind === "walk" || /\bwalk\b/.test(title)) return "Morning walk";
  if (piece.part_kind === "interview" || /\binterview\b/.test(title)) return "Interview";
  if (/\bpress conference\b/.test(title)) return "Press conference";
  if (piece.part_kind === "conversation" || piece.kind === "conversation") return "Conversation";
  return "Lecture";
}

/** Words for the small kinds of text that are not a plain book chapter. */
const BOOK_KINDS: Record<string, string> = {
  article: "Article",
  dictation: "Dictation",
  introduction: "Introduction",
  preface: "Preface",
  foreword: "Foreword",
  afterword: "Afterword",
  dedication: "Dedication",
  "chapter summary": "Chapter summary",
  diary: "Diary",
  poem: "Poem",
  document: "Document",
  excerpts: "Excerpts",
};

/** The quiet line above a passage: what, where, who. */
export function labelOf(piece: Piece): string {
  const writer = writerName(piece.writer);
  const parts = ((): string[] => {
    switch (passageType(piece)) {
      case "verse":
        return [readableCite(piece), "Translation", writer === PRABHUPADA ? "" : writer];
      case "purport":
        return [
          readableCite(piece),
          piece.collection === "acharyas" ? "Commentary" : "Purport",
          writer,
        ];
      case "lecture":
        return [
          talkKind(piece),
          [piece.part_place, yearOf(piece.part_date)].filter(Boolean).join(", "),
          // The names alone: the colon belongs before spoken words, not in a label.
          speakersOf(piece).names.map((name) => name.replace(/[\s:：]+$/u, "")).join(" · "),
        ];
      case "letter":
        return ["Letter", piece.part_sent_to ? `to ${piece.part_sent_to}` : "", yearOf(piece.part_date)];
      case "book": {
        const { division, chapter } = placeOf(piece);
        const kind = BOOK_KINDS[piece.kind] ?? "";
        return [bookName(piece), division ?? "", chapter ?? "", kind === chapter ? "" : kind, writer];
      }
    }
  })();
  return parts.filter(Boolean).join(" · ");
}

/** The note under the label: whose words these are not, or who is not known. */
export function noteOf(piece: Piece): string {
  const note = provenanceNote(piece);
  if (note) return note;
  return passageType(piece) === "lecture" && speakersOf(piece).uncertain
    ? UNIDENTIFIED_SPEAKER_NOTICE
    : "";
}

/**
 * The words a visitor may cite: "BG 2.13", a talk's title, or the book with its
 * chapter. Letters are named by receiver and date, which travel beside it.
 */
export function referenceOf(piece: Piece): string | null {
  switch (passageType(piece)) {
    case "verse":
    case "purport": return piece.cite;
    case "lecture": return piece.part_title;
    case "letter": return piece.part_sent_to ? `Letter to ${piece.part_sent_to}` : piece.part_title;
    case "book": {
      const { division, chapter } = placeOf(piece);
      return [piece.book_title, division, chapter].filter(Boolean).join(", ") || null;
    }
  }
}

/** A letter without this framing would read as a rule for everyone. */
export function contextNoticeOf(piece: Piece): string | null {
  if (passageType(piece) !== "letter" || !piece.part_sent_to || !piece.part_date) return null;
  return `Specific correspondence — Letter to ${piece.part_sent_to}, ${yearOf(piece.part_date) || piece.part_date}`;
}

/** The exact paragraph on its source page; a translation links to its verse. */
export function linkOf(piece: Piece): string | null {
  const link = passageType(piece) === "verse"
    ? piece.verse_link
    : (piece.paragraphs ?? []).find((p) => p.link)?.link ?? piece.verse_link ?? piece.part_link;
  const url = link || piece.book_link;
  return url && /^https?:\/\//.test(url) ? url : null;
}

/* ── a candidate for the page ─────────────────────────────────────────────── */

/** One found piece on its way through judging, sorting and checking. */
export interface Candidate {
  passage_key: string;
  source_type: PassageType;
  retrieval_text: string;
  reference: string | null;
  speaker: string | null;
  recipient: string | null;
  occurred_on: string | null;
  location: string | null;
  /** Points from the joined searches; 0 for a verse found only by its name. */
  fusedScore: number;
  /** The visitor named this verse. It is always on the page, always first. */
  pinned: boolean;
  piece: Piece;
}

export function candidateFrom(piece: Piece, fusedScore: number, pinned: boolean): Candidate {
  const type = passageType(piece);
  if (piece.collection === "acharyas") {
    // Here the "writer" of a translation is only its translator: acharyas.ts knows who speaks.
    const { acharya, place } = describe(piece);
    return {
      passage_key: piece.id,
      source_type: type,
      retrieval_text: piece.search_text || piece.body,
      reference: `${place.before}${place.title}${place.after}`,
      speaker: acharya,
      recipient: null,
      occurred_on: null,
      location: null,
      fusedScore,
      pinned,
      piece,
    };
  }
  return {
    passage_key: piece.id,
    source_type: type,
    retrieval_text: piece.search_text || piece.body,
    reference: referenceOf(piece),
    speaker: type === "lecture"
      ? speakersOf(piece).names.join(" · ") || null
      : writerName(piece.writer) || null,
    recipient: type === "letter" ? piece.part_sent_to : null,
    occurred_on: type === "letter" || type === "lecture" ? piece.part_date : null,
    location: type === "letter" || type === "lecture" ? piece.part_place : null,
    fusedScore,
    pinned,
    piece,
  };
}
