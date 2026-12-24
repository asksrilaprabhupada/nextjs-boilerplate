/** Attribution: what is said above a passage, and what is never claimed. */
import { describe, expect, it } from "vitest";
import {
  contextNoticeOf,
  labelOf,
  linkOf,
  noteOf,
  placeOf,
  referenceOf,
  speakersOf,
  talkKind,
} from "@/app/lib/search-v2/passage";
import { UNIDENTIFIED_SPEAKER_NOTICE } from "@/app/lib/21-transcript-attribution";
import { letter, paragraph, piece, purport, talk, verse } from "./helpers/library";

describe("labels", () => {
  it("names verse, purport, book chapter, talk and letter", () => {
    expect(labelOf(verse("2/13"))).toBe("Bhagavad-gītā 2.13 · Translation");
    expect(labelOf(purport("2/13"))).toBe("Bhagavad-gītā 2.13 · Purport · Śrīla Prabhupāda");
    expect(labelOf(piece())).toBe(
      "The Nectar of Devotion · Chapter 11: Aspects of Transcendental Service · Śrīla Prabhupāda",
    );
    expect(labelOf(talk())).toBe("Lecture · Los Angeles, 1974 · Śrīla Prabhupāda:");
    expect(labelOf(letter())).toBe("Letter · to Someone · 1970");
  });

  it("calls a walk a walk and a conversation a conversation", () => {
    expect(talkKind(talk({ part_kind: "walk" }))).toBe("Morning walk");
    expect(talkKind(talk({ part_kind: "conversation" }))).toBe("Conversation");
    expect(talkKind(talk())).toBe("Lecture");
  });

  it("gives a reference a visitor can cite", () => {
    expect(referenceOf(verse("2/13"))).toBe("BG 2.13");
    expect(referenceOf(piece())).toBe(
      "The Nectar of Devotion, Chapter 11: Aspects of Transcendental Service",
    );
    expect(referenceOf(letter())).toBe("Letter to Someone");
  });

  it("knows the shelf: book, canto or līlā, chapter", () => {
    expect(placeOf(verse("8/128", {
      book_id: "cc", book_title: "Śrī Caitanya-caritāmṛta", canto_id: "cc/madhya",
      chapter_id: "cc/madhya/8", part_number: "8",
    }))).toEqual({ book: "Śrī Caitanya-caritāmṛta", division: "Madhya-līlā", chapter: "Chapter 8" });
    expect(placeOf(talk())).toEqual({ book: null, division: null, chapter: null });
  });
});

describe("whose words", () => {
  it("says nothing extra about his own", () => {
    expect(noteOf(purport("2/13"))).toBe("");
    expect(noteOf(talk())).toBe("");
  });

  it("says plainly when a purport is his disciples' or another writer's", () => {
    expect(noteOf(purport("2/13", 1, { writer: "Disciples of Srila Prabhupada", has_prabhupada: false })))
      .toMatch(/his disciples after his passing/);
    expect(noteOf(piece({ writer: "Someone Else", has_prabhupada: false })))
      .toBe("Written by Someone Else — not Śrīla Prabhupāda's words");
    expect(labelOf(piece({ writer: "Someone Else", has_prabhupada: false }))).not.toContain("Śrīla Prabhupāda");
  });

  it("names everyone who speaks, in order, and nobody for notes", () => {
    const speakers = speakersOf(talk({
      paragraphs: [
        paragraph({ body: "[Recording begins]", role: "note" }),
        paragraph({ speaker: "Devotee", speaker_from: "printed" }),
        paragraph({ speaker: "Prabhupāda", speaker_from: "printed", by_prabhupada: true }),
        paragraph({ speaker: "Devotee", speaker_from: "above" }),
      ],
    }));
    expect(speakers).toEqual({ names: ["Devotee", "Śrīla Prabhupāda"], uncertain: false });
  });

  it.each(["unknown", "the two sites differ"])("never presents a doubtful speaker (%s) as known", (from) => {
    const doubtful = talk({
      paragraphs: [paragraph({ speaker: "Prabhupāda", speaker_from: from, by_prabhupada: true })],
    });
    expect(speakersOf(doubtful)).toEqual({ names: [], uncertain: true });
    expect(noteOf(doubtful)).toBe(UNIDENTIFIED_SPEAKER_NOTICE);
    expect(labelOf(doubtful)).toBe("Lecture · Los Angeles, 1974");
  });
});

describe("framing and links", () => {
  it("frames a letter as correspondence", () => {
    expect(contextNoticeOf(letter())).toBe("Specific correspondence — Letter to Someone, 1970");
    expect(contextNoticeOf(talk())).toBeNull();
  });

  it("links to the exact paragraph, or to the verse", () => {
    expect(linkOf(purport("2/13", 2))).toBe("https://vedabase.io/en/library/bg/2/13/#bb2");
    expect(linkOf(verse("2/13"))).toBe("https://vedabase.io/en/library/bg/2/13/");
    expect(linkOf(piece({ book_link: "javascript:alert(1)" }))).toBeNull();
  });
});
