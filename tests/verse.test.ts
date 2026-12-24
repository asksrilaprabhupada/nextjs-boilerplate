/** The verse page: found by id or by a written reference, and honest about its writer. */
import { describe, expect, it } from "vitest";
import { isVerseId, verseById, verseByReference, type VerseRow } from "@/app/lib/30-verse";
import { door } from "./helpers/library";

const CTX = { requestId: "r1", stage: "verse" };
const row = (over: Partial<VerseRow> = {}): VerseRow => ({
  id: "bg/2/13", book_id: "bg", book_title: "Bhagavad-gītā As It Is", collection: "prabhupada", cite: "BG 2.13",
  sanskrit: null, transliteration: null, synonyms: null, translation: "[Made-up translation.]",
  translator: "Srila Prabhupada", link: "https://vedabase.io/en/library/bg/2/13/",
  chapter_number: "2", chapter_title: "Contents of the Gītā Summarized", chapter_label: "Chapter Two",
  canto_number: null, canto_title: null, canto_label: null,
  texts: [
    { text_id: "bg/2/13/purport", kind: "purport", writer: "Srila Prabhupada", body: "[One.]" },
    { text_id: "bg/2/13/purport", kind: "purport", writer: "Srila Prabhupada", body: "[Two.]" },
  ],
  previous_id: "bg/2/12", next_id: "bg/2/14", ...over,
});

describe("a verse", () => {
  it("is read by its id", async () => {
    expect(await verseById(door({ read_verse: [row()] }), "bg/2/13", CTX)).toMatchObject({
      reference: "Bhagavad-gītā 2.13",
      chapterLine: "Chapter 2: Contents of the Gītā Summarized",
      note: "",
      purports: [{ label: "Purport · Śrīla Prabhupāda", paragraphs: ["[One.]", "[Two.]"] }],
      previousId: "bg/2/12",
      nextId: "bg/2/14",
    });
  });

  it("is found by a written reference", async () => {
    const db = door({ find_verse: [{ id: "x", verse_id: "bg/2/13" }], read_verse: [row()] });
    expect((await verseByReference(db, "Bg. 2.13", CTX))?.id).toBe("bg/2/13");
    expect(await verseByReference(db, "no reference", CTX)).toBeNull();
  });

  it("says when the words are his disciples'", async () => {
    const verse = await verseById(door({ read_verse: [row({
      id: "sb/10/14/8", translator: "Disciples of Srila Prabhupada", texts: [],
    })] }), "sb/10/14/8", CTX);
    expect(verse?.note).toMatch(/his disciples/);
  });

  it("does not open other shelves or odd addresses", async () => {
    const db = door({ read_verse: [row({ collection: "acharyas" })] });
    expect(await verseById(db, "bg-visvanatha/2/13", CTX)).toBeNull();
    expect(isVerseId("bg/18/61-62")).toBe(true);
    for (const bad of ["", "bg", "../etc/passwd", "bg/2/13; drop", "bg//13"]) expect(isVerseId(bad)).toBe(false);
  });

  it("is an error, not a missing verse, when the library does not answer", async () => {
    await expect(verseById(door({ read_verse: new Error("57014") }), "bg/2/13", CTX)).rejects.toThrow();
  });
});
