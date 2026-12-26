/** Dig Deeper: the filters of both sides, their numbers, and the order of the books. Every text here is made up. */
import { describe, expect, it } from "vitest";
import { HIS_FACETS, inBookOrder } from "@/app/lib/31-dig-deeper";
import {
  chosenOf, fitsShelf, optionsOf, press, tickOf, usefulFacets, type Facet, type ShelfChoice, type ShelfOption,
} from "@/app/lib/48-shelf-filters";
import { acharyaSide } from "@/app/lib/49-acharya-shelf";
import { buildShelf } from "@/app/lib/search-v2/acharyas";
import { toWireAdditional } from "@/app/lib/search-v2/adapt";
import { toCards } from "@/app/lib/search-v2/advanced";
import type { Piece } from "@/app/lib/search-v2/library";
import type { VerifiedPassage } from "@/app/lib/search-v2/verify";
import { commentary, ownVerse, SHELF } from "./helpers/acharyas";
import { letter, piece, purport, ranked, talk, verse } from "./helpers/library";

const line = (p: Piece) => toWireAdditional({ candidate: ranked(p), snippet: "…" });
const sb = (canto: string, chapter: string, number: string) => verse(`${chapter}/${number}`, {
  id: `sb/${canto}/${chapter}/${number}/translation/piece-1`, book_id: "sb", book_title: "Śrīmad-Bhāgavatam",
  canto_id: `sb/${canto}`, chapter_id: `sb/${canto}/${chapter}`, part_number: chapter,
  cite: `SB ${canto}.${chapter}.${number}`,
});
const walk = { kind: "conversation", part_kind: "walk", part_title: "Morning Walk", part_place: "Bombay" };

const HIS = [
  letter({ part_date: "1972-03-15" }), talk({ part_date: "1975-05-01" }), piece(), sb("10", "2", "1"),
  sb("2", "9", "4"), sb("2", "9", "30"), sb("2", "3", "1"), purport("6/34"),
  talk({ part_date: "1975-01-01", ...walk }), talk({ part_date: "1968-01-01", part_title: "Ratha-yātrā Address" }), verse("2/40"),
].map(line);

/** "Books 7 (Purports 1 …)" for a whole filter. */
const told = (options: readonly ShelfOption[]): string[] =>
  options.map((o) => `${o.name} ${o.count}${o.inside.length ? ` (${told(o.inside).join(", ")})` : ""}`);
const facet = <P,>(facets: readonly Facet<P>[], id: string) => facets.find((f) => f.id === id)!;
const his = (id: string, choice: ShelfChoice = {}) => told(optionsOf(HIS, facet(HIS_FACETS, id), HIS_FACETS, choice));
const fitting = (choice: ShelfChoice) => HIS.filter((p) => fitsShelf(p, HIS_FACETS, choice));

describe("Śrīla Prabhupāda's side", () => {
  it("offers every kind, and a book down to its chapter, with the number behind each", () => {
    expect(his("kind")).toEqual([
      "Books 7 (Translations of verses 5, Purports 1, Chapters of books 1)", "Talks 3 (Lectures 2, Morning walks 1)", "Letters 1",
    ]);
    expect(his("book")).toEqual([
      "Bhagavad-gītā As It Is 2 (Chapter 2 1, Chapter 6 1)",
      "Śrīmad-Bhāgavatam 4 (Canto 2 3 (Chapter 3 1, Chapter 9 2), Canto 10 1)",
      "The Nectar of Devotion 1",
    ]);
  });

  it("knows what a lecture is on, its year and place, and who received a letter", () => {
    expect(his("about")).toEqual(["Śrīmad-Bhāgavatam 1", "Other subjects 1"]);
    expect(his("year")).toEqual(["1968 1", "1972 1", "1975 2"]);
    expect(his("place")).toEqual(["Los Angeles 3", "Bombay 1"]);
    expect(his("to")).toEqual(["Someone 1"]);
  });

  it("joins ticks of one filter with “or”, and two filters with “and”", () => {
    expect(fitting({ kind: ["Books › Purports", "Letters"] })).toHaveLength(2);
    expect(fitting({ book: ["Śrīmad-Bhāgavatam › Canto 2 › Chapter 9"] }).map((p) => p.reference)).toEqual(["SB 2.9.4", "SB 2.9.30"]);
    expect(fitting({ kind: ["Talks"], year: ["1975"], place: ["Bombay"] })).toHaveLength(1);
  });

  it("counts beside the other filters, and moves nothing", () => {
    // 1968 has no passage from Bombay: it says so and keeps its place.
    expect(his("year", { place: ["Bombay"] })).toEqual(["1968 0", "1972 0", "1975 1"]);
    // A filter does not count against itself: a second year can still be added.
    expect(his("year", { year: ["1975"] })).toEqual(["1968 1", "1972 1", "1975 2"]);
  });

  it("sorts books by canto, chapter and verse, then talks and letters by date", () => {
    expect([...HIS].sort(inBookOrder).map((p) => (p.type === "lecture" || p.type === "letter" ? p.date : p.reference))).toEqual([
      "BG 2.40", "BG 6.34", "SB 2.3.1", "SB 2.9.4", "SB 2.9.30", "SB 10.2.1", "The Nectar of Devotion, Chapter 11: Aspects of Transcendental Service",
      "1968-01-01", "1975-01-01", "1975-05-01", "1972-03-15",
    ]);
  });

  it("still sorts an answer that was kept before talks said what they were", () => {
    const old = HIS.map((p) => ({ ...p, talk: undefined }));
    expect(told(optionsOf(old, facet(HIS_FACETS, "kind")))[1]).toBe("Talks 3");
  });
});

describe("one press", () => {
  const book = "Śrīmad-Bhāgavatam", canto = `${book} › Canto 2`;

  it("goes from a book to its canto and back, and takes a tick away", () => {
    const whole = press({ year: ["1975"] }, "book", book);
    const part = press(whole, "book", canto);
    expect(part).toEqual({ year: ["1975"], book: [canto] });
    expect([tickOf(part, "book", canto), tickOf(part, "book", book), tickOf(part, "book", `${book} › Canto 10`)]).toEqual(["on", "part", "off"]);
    expect(press(part, "book", book)).toEqual(whole);
    expect(press(whole, "book", book)).toEqual({ year: ["1975"] });
    expect(press(press(part, "book", `${book} › Canto 10`), "book", "The Nectar of Devotion").book).toHaveLength(3);
  });

  it("never takes Canto 1 for Canto 10", () => {
    expect(tickOf({ book: [`${book} › Canto 10`] }, "book", `${book} › Canto 1`)).toBe("off");
  });

  it("names what is chosen in plain words", () => {
    const names = chosenOf(HIS_FACETS, { kind: ["Talks › Lectures"], book: [canto], to: ["Someone"] }).map((c) => c.name);
    expect(names).toEqual(["Lectures", "Śrīmad-Bhāgavatam · Canto 2", "Letters to Someone"]);
  });
});

describe("the previous ācāryas' side", () => {
  const shelf = buildShelf(SHELF);
  const { facets, bookOrder } = acharyaSide(shelf.filters);
  const cards = toCards([
    ownVerse(), commentary("11/23/47"), commentary("10/47/33"), commentary("10/47/5"),
    commentary("10/47/5", 1, {
      id: "bg-baladeva/6/35/commentary/piece-1", text_id: "bg-baladeva/6/35/commentary", verse_id: "bg-baladeva/6/35",
      book_id: "bg-baladeva", book_title: "Bhagavad-gītā", writer: "Baladeva Vidyābhūṣaṇa", cite: "BG 6.35", book_translator: "Somebody Else",
    }),
  ].map((p) => ({ piece: p, text: p.body, purport: null, candidate: ranked(p) }) as VerifiedPassage));
  const theirs = (id: string, choice: ShelfChoice = {}) => told(optionsOf(cards, facet(facets, id), facets, choice));

  it("offers ācārya, scripture down to the chapter, book, kind and translator", () => {
    expect(theirs("by")).toEqual(["Śrīla Viśvanātha Cakravartī Ṭhākura 3", "Śrīla Baladeva Vidyābhūṣaṇa 1", "Śrīla Rūpa Gosvāmī 1"]);
    expect(theirs("scripture")).toEqual([
      "Bhagavad-gītā 1", "Śrīmad-Bhāgavatam 3 (Canto 10 2, Canto 11 1)", "Other books 1",
    ]);
    expect(theirs("book")).toContain("Sārārtha-darśinī, on Śrīmad-Bhāgavatam 3");
    expect(theirs("kind")).toEqual(["Commentaries on a verse 4", "Their own books 1"]);
    expect(theirs("translator")).toEqual(["HH Bhanu Swami 4", "Somebody Else 1"]);
  });

  it("puts the commentaries in the order of the verses, and the ācāryas' own books last", () => {
    expect([...cards].sort(bookOrder).map((c) => c.number)).toEqual(["6.35", "10.47.5", "10.47.33", "11.23.47", "2.5.1"]);
  });

  it("leaves out a filter that offers no choice", () => {
    const one = cards.filter((c) => c.acharya.includes("Viśvanātha"));
    expect(usefulFacets(one, facets).map((f) => f.id)).toEqual(["scripture"]);
    // An answer kept from before these filters still opens, sorted by its ācāryas.
    const old = cards.map((card) => ({ ...card, fit: undefined }));
    expect(usefulFacets(old, facets).map((f) => f.id)).toEqual(["by", "translator"]);
  });
});
