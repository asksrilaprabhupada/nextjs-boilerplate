/** Dig Deeper: the filters of both sides, their numbers, whose words they are, and the order. Every text here is made up. */
import { describe, expect, it } from "vitest";
import { HIS_FACETS, inBookOrder } from "@/app/lib/31-dig-deeper";
import {
  chosenOf, fitsShelf, optionsOf, press, tickOf, usefulFacets, type Facet, type ShelfChoice, type ShelfOption,
} from "@/app/lib/48-shelf-filters";
import { acharyaSide } from "@/app/lib/49-acharya-shelf";
import { facetsOf, hisShelf, shelvesInOrder, theirShelf, voiceOf, type Shelved } from "@/app/lib/50-one-shelf";
import { buildShelf } from "@/app/lib/search-v2/acharyas";
import { toWirePassage } from "@/app/lib/search-v2/adapt";
import { toCards } from "@/app/lib/search-v2/advanced";
import type { Piece } from "@/app/lib/search-v2/library";
import type { VerifiedPassage } from "@/app/lib/search-v2/verify";
import type { SearchResults } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";
import { commentary, ownVerse, SHELF } from "./helpers/acharyas";
import { letter, paragraph, piece, purport, ranked, talk, verse } from "./helpers/library";

const line = (p: Piece, score = 0.5, pinned = false) =>
  toWirePassage({ piece: p, text: p.body, purport: null, candidate: ranked(p, score, pinned) });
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
].map((p) => line(p));

/** "Books 7 (Purports 1 …)" for a whole filter. */
const told = (options: readonly ShelfOption[]): string[] =>
  options.map((o) => `${o.name} ${o.count}${o.inside.length ? ` (${told(o.inside).join(", ")})` : ""}`);
const facet = <P,>(facets: readonly Facet<P>[], id: string) => facets.find((f) => f.id === id)!;
const his = (id: string, choice: ShelfChoice = {}) => told(optionsOf(HIS, facet(HIS_FACETS, id), HIS_FACETS, choice));
const fitting = (choice: ShelfChoice) => HIS.filter((p) => fitsShelf(p, HIS_FACETS, choice));

describe("Śrīla Prabhupāda's side", () => {
  it("offers every kind, and a book down to its chapter, with the number behind each", () => {
    expect(his("kind")).toEqual([
      "Books 7 (Translations of verses 5, Purports 1, Chapters of books 1)", "Talks 3 (Lectures 2 (Śrīmad-Bhāgavatam 1, Other subjects 1), Morning walks 1)", "Letters 1",
    ]);
    expect(his("book")).toEqual([
      "Bhagavad-gītā As It Is 2 (Chapter 2 1, Chapter 6 1)",
      "Śrīmad-Bhāgavatam 4 (Canto 2 3 (Chapter 3 1, Chapter 9 2), Canto 10 1)",
      "The Nectar of Devotion 1",
    ]);
  });

  it("knows the year, the place, and to whom a letter was written", () => {
    expect(his("year")).toEqual(["1968 1", "1972 1", "1975 2"]);
    expect(his("place")).toEqual(["Los Angeles 3", "Bombay 1"]);
    const letters = [letter(), letter({ part_sent_to: "Somebody Else" })].map((p) => line(p));
    expect(told(optionsOf(letters, facet(HIS_FACETS, "kind")))).toEqual(["Letters 2 (Somebody Else 1, Someone 1)"]);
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

describe("whose words", () => {
  const said = (...speakers: (string | null)[]) => talk({
    paragraphs: speakers.map((speaker) => paragraph({ body: "[Made-up words.]", speaker, speaker_from: speaker ? "printed" : null })),
  });

  it("puts his name first, and says who else speaks", () => {
    expect(voiceOf(line(talk()))).toEqual({ name: "Śrīla Prabhupāda", where: "Lecture · Los Angeles, 1974" });
    expect(voiceOf(line(said("Dr. Patel:", "Prabhupāda")))).toEqual({
      name: "Śrīla Prabhupāda", where: "Lecture · Los Angeles, 1974 · with Dr. Patel",
    });
    expect(voiceOf(line(purport("6/34")))).toEqual({ name: "Śrīla Prabhupāda", where: "Bhagavad-gītā 6.34 · Purport" });
    expect(voiceOf(line(verse("6/34"))).where).toBe("Bhagavad-gītā 6.34 · Translation");
    expect(voiceOf(line(letter()))).toEqual({ name: "Śrīla Prabhupāda", where: "Letter · to Someone · 1970" });
  });

  it("never gives him the words of somebody else, or of nobody known", () => {
    expect(voiceOf(line(said("Dr. Patel"))).name).toBe("Dr. Patel");
    expect(voiceOf(line(said(null))).name).toBe("Speaker not identified");
    expect(voiceOf({ ...line(purport("6/34")), speaker: null }).name).toBe("Writer not named");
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
    const names = chosenOf(HIS_FACETS, { kind: ["Talks › Lectures", "Talks › Lectures › Bhagavad-gītā", "Letters › Someone"], book: [canto] }).map((c) => c.name);
    expect(names).toEqual(["Lectures", "Lectures on: Bhagavad-gītā", "Letters to Someone", "Śrīmad-Bhāgavatam · Canto 2"]);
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

  it("offers ācārya, scripture down to the chapter, book and kind", () => {
    expect(theirs("by")).toEqual(["Śrīla Viśvanātha Cakravartī Ṭhākura 3", "Śrīla Baladeva Vidyābhūṣaṇa 1", "Śrīla Rūpa Gosvāmī 1"]);
    expect(theirs("scripture")).toEqual([
      "Bhagavad-gītā 1", "Śrīmad-Bhāgavatam 3 (Canto 10 2, Canto 11 1)", "Other books 1",
    ]);
    expect(theirs("book")).toContain("Sārārtha-darśinī, on Śrīmad-Bhāgavatam 3");
    expect(theirs("kind")).toEqual(["Commentaries on a verse 4", "Their own books 1"]);
  });

  it("puts the commentaries in the order of the verses, and the ācāryas' own books last", () => {
    expect([...cards].sort(bookOrder).map((c) => c.number)).toEqual(["6.35", "10.47.5", "10.47.33", "11.23.47", "2.5.1"]);
  });

  it("leaves out a filter that offers no choice", () => {
    const one = cards.filter((c) => c.acharya.includes("Viśvanātha"));
    expect(usefulFacets(one, facets).map((f) => f.id)).toEqual(["scripture"]);
    // An answer kept from before these filters still opens, sorted by its ācāryas.
    const old = cards.map((card) => ({ ...card, fit: undefined }));
    expect(usefulFacets(old, facets).map((f) => f.id)).toEqual(["by"]);
  });
});

describe("everything in one list", () => {
  const shelf = buildShelf(SHELF);
  const card = (p: Piece, score: number | null, pinned = false) =>
    toCards([{ piece: p, text: p.body, purport: null, candidate: ranked(p, score, pinned) } as VerifiedPassage])[0];
  const hisAnswer = {
    passages: [line(purport("6/34"), 0.9), line(talk(), 0.6)],
    additional: [
      line(talk({ part_title: "Bhagavad-gītā 6.35", part_date: "1969-01-01" }), 0.4), line(letter(), 0.3),
      line(talk({ part_title: "Ratha-yātrā Address" }), 0.2), line(sb("2", "9", "4"), 0.1), line(piece(), 0.05),
    ],
  } as unknown as SearchResults;
  const theirAnswer = {
    passages: [card(commentary("10/47/33"), 0.8), card(commentary("11/23/47"), 0.5), card(ownVerse(), 0.35)], filters: shelf.filters,
  } as unknown as AdvancedResults;
  const his = hisShelf(hisAnswer), theirs = theirShelf(theirAnswer), all = [...his, ...theirs];
  const facets = facetsOf("all", all, theirAnswer);
  const everything = (id: string, choice: ShelfChoice = {}) => told(optionsOf(all, facet(facets, id), facets, choice));
  const scores = (list: readonly Shelved[]) => list.map((s) => (s.side === "prabhupada" ? s.p.rerankScore : s.p.score));

  it("holds the best twenty too, and offers writer, scripture and kind over both sides", () => {
    expect(his).toHaveLength(7);
    expect(facets.map((f) => f.name)).toEqual(["Writer", "Scripture", "Kind"]);
    // His name stands first, whoever has more passages.
    expect(everything("writer")).toEqual(["Śrīla Prabhupāda 7", "Śrīla Viśvanātha Cakravartī Ṭhākura 2", "Śrīla Rūpa Gosvāmī 1"]);
    expect(everything("scripture")).toEqual([
      "Bhagavad-gītā 2",
      "Śrīmad-Bhāgavatam 4 (Canto 1 1, Canto 2 1, Canto 10 1, Canto 11 1)",
      "His other books 1", "The ācāryas' other books 1",
    ]);
    expect(everything("kind")).toContain("Commentaries on a verse 2");
    // A purport, a lecture on it and a commentary are one scripture.
    expect(everything("writer", { scripture: ["Śrīmad-Bhāgavatam"] }).slice(0, 2)).toEqual([
      "Śrīla Prabhupāda 2", "Śrīla Viśvanātha Cakravartī Ṭhākura 2",
    ]);
  });

  it("mixes both sides by how well they fit the question", () => {
    const [one, none] = shelvesInOrder(his, theirs, "best", theirAnswer, true);
    expect(none).toBeUndefined();
    expect(scores(one)).toEqual([0.9, 0.8, 0.6, 0.5, 0.4, 0.35, 0.3, 0.2, 0.1, 0.05]);
  });

  it("puts a verse the visitor named before everything else, his words first", () => {
    const named = [...theirShelf({ ...theirAnswer, passages: [card(commentary("10/47/5"), 0.1, true)] }),
      ...hisShelf({ ...hisAnswer, additional: [line(verse("2/13"), 0.05, true)] })];
    const [[first, second]] = shelvesInOrder(
      named.filter((s) => s.side === "prabhupada"), named.filter((s) => s.side === "acharyas"), "best", theirAnswer, true,
    );
    expect([first.side, second.side]).toEqual(["prabhupada", "acharyas"]);
    expect(first.p).toMatchObject({ reference: "BG 2.13", named: true });
  });

  it("keeps two lists, his first, when one side was not judged, and in the order of the books", () => {
    expect(shelvesInOrder(his, theirs, "best", theirAnswer, false)).toEqual([his, theirs]);
    const [first, second] = shelvesInOrder(his, theirs, "book", theirAnswer, true);
    expect(first.map((s) => s.p)).toEqual(his.map((s) => s.p as SearchResults["passages"][number]).sort(inBookOrder));
    expect(second.map((s) => (s.side === "acharyas" ? s.p.number : ""))).toEqual(["10.47.33", "11.23.47", "2.5.1"]);
    expect(shelvesInOrder([], theirs, "best", theirAnswer, true)).toEqual([theirs]);
  });

  it("still shows the first lines of an answer that was kept before every passage came with its words", () => {
    const { text, ...old } = line(letter());
    const [kept] = hisShelf({ passages: [], additional: [{ ...old, snippet: "Its first lines…" }] } as unknown as SearchResults);
    expect(text).not.toBe("");
    expect(kept.p.text).toBe("Its first lines…");
  });
});
