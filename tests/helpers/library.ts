/** Made-up library rows and a made-up door, for tests that need no network. */
import type { Piece, PieceParagraph } from "@/app/lib/search-v2/library";
import { candidateFrom, type Candidate } from "@/app/lib/search-v2/passage";
import type { RankedCandidate } from "@/app/lib/search-v2/rerank";
import type { RpcCapableClient, RpcResult } from "@/app/lib/search-v2/rpc";

export function paragraph(over: Partial<PieceParagraph> = {}): PieceParagraph {
  return {
    id: "p1",
    body: "A paragraph of the source.",
    speaker: null,
    speaker_from: null,
    by_prabhupada: false,
    role: null,
    heading: null,
    link: null,
    ...over,
  };
}

/** A prose piece of The Nectar of Devotion unless told otherwise. */
export function piece(over: Partial<Piece> = {}): Piece {
  const body = over.body ?? "[Made-up text long enough to pass the floor for fragments of the library.]";
  return {
    id: "nod/11/piece-1",
    kind: "prose",
    writer: "Srila Prabhupada",
    collection: "prabhupada",
    has_prabhupada: true,
    piece: 1,
    body,
    search_text: body,
    understanding_tags: null,
    practice_tags: null,
    text_id: null,
    verse_id: null,
    chapter_id: "nod/11",
    canto_id: null,
    book_id: "nod",
    book_title: "The Nectar of Devotion",
    book_author: null,
    book_translator: null,
    book_link: "https://vedabase.io/en/library/nod/",
    cite: null,
    verse_label: null,
    verse_number: null,
    sanskrit: null,
    transliteration: null,
    script: null,
    synonyms: null,
    translation: null,
    translator: null,
    verse_link: null,
    part_kind: "chapter",
    part_number: "11",
    part_title: "Aspects of Transcendental Service",
    part_label: null,
    part_date: null,
    part_place: null,
    part_sent_to: null,
    part_link: null,
    canto_title: null,
    canto_label: null,
    paragraphs: [paragraph({ body })],
    purport: null,
    ...over,
  };
}

/** The translation of a made-up Bhagavad-gītā verse, e.g. verse("2/13"). */
export function verse(address: string, over: Partial<Piece> = {}): Piece {
  const [chapter, number] = address.split("/");
  const translation = over.translation ?? `[Translation of ${address}.]`;
  return piece({
    id: `bg/${address}/translation/piece-1`,
    kind: "translation",
    body: translation,
    translation,
    translator: "Srila Prabhupada",
    verse_id: `bg/${address}`,
    chapter_id: `bg/${chapter}`,
    book_id: "bg",
    book_title: "Bhagavad-gītā As It Is",
    cite: `BG ${chapter}.${number}`,
    verse_number: number,
    verse_link: `https://vedabase.io/en/library/bg/${address}/`,
    part_number: chapter,
    part_title: "Contents of the Gītā Summarized",
    paragraphs: null,
    ...over,
  });
}

/** One paragraph of the purport of that verse. */
export function purport(address: string, n = 1, over: Partial<Piece> = {}): Piece {
  const body = over.body ?? `[Paragraph ${n} of the purport of ${address}, long enough to be a passage of its own.]`;
  return verse(address, {
    id: `bg/${address}/purport/piece-${n}`,
    kind: "purport",
    body,
    text_id: `bg/${address}/purport`,
    piece: n,
    paragraphs: [paragraph({ body, link: `https://vedabase.io/en/library/bg/${address}/#bb${n}` })],
    ...over,
  });
}

export function talk(over: Partial<Piece> = {}): Piece {
  return piece({
    id: "transcripts/740110sbla/piece-1",
    kind: "lecture",
    chapter_id: "transcripts/740110sbla",
    book_id: "transcripts",
    book_title: "Lectures and conversations",
    part_kind: "lecture",
    part_title: "Śrīmad-Bhāgavatam 1.16.13",
    part_number: null,
    part_date: "1974-01-10",
    part_place: "Los Angeles",
    body: "Śrīla Prabhupāda: [His made-up words in a talk, long enough to be a passage of their own.]",
    paragraphs: [paragraph({
      body: "[His made-up words in a talk, long enough to be a passage of their own.]",
      speaker: "Prabhupāda",
      speaker_from: "printed",
      by_prabhupada: true,
    })],
    ...over,
  });
}

export function letter(over: Partial<Piece> = {}): Piece {
  return piece({
    id: "letters/letter-to-someone/piece-1",
    kind: "letter",
    chapter_id: "letters/letter-to-someone",
    book_id: "letters",
    book_title: "Letters",
    part_kind: "letter",
    part_title: "Letter to Someone",
    part_number: null,
    part_date: "1970-01-30",
    part_place: "Los Angeles",
    part_sent_to: "Someone",
    ...over,
  });
}

export function candidate(p: Piece, points = 0.5, pinned = false): Candidate {
  return candidateFrom(p, points, pinned);
}

export function ranked(p: Piece, rerankScore: number | null = 0.5, pinned = false): RankedCandidate {
  return { ...candidate(p, 0.5, pinned), alternates: [], rerankScore } as RankedCandidate;
}

/** Answers each function from the table; anything else is an error, as it would be. */
export function door(
  answers: Record<string, unknown[] | Error | ((args: Record<string, unknown>) => unknown[] | Error)>,
): RpcCapableClient & { calls: { fn: string; args: Record<string, unknown> }[] } {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    rpc(fn, args = {}): Promise<RpcResult> {
      calls.push({ fn, args });
      const answer = answers[fn];
      const rows = typeof answer === "function" ? answer(args) : answer;
      if (rows === undefined) return Promise.resolve({ data: null, error: { code: "function" } });
      if (rows instanceof Error) return Promise.resolve({ data: null, error: { code: rows.message } });
      return Promise.resolve({ data: rows, error: null });
    },
  };
}
