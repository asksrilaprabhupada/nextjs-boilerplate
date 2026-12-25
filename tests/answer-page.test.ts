/** What the answer page says: warnings, copies, citations, and the Dig Deeper shelf. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { incompleteSearchWarning } from "@/app/components/results/02-incomplete-search-warning";
import { citationParts, citeFor } from "@/app/components/results/04-citation-bar";
import {
  transcriptSpeakerDisplay,
  UNIDENTIFIED_SPEAKER_NOTICE,
} from "@/app/lib/21-transcript-attribution";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { buildPassageCopyText } from "@/app/lib/23-passage-copy";
import { SEARCH_PROGRESS_LABELS } from "@/app/lib/24-search-progress";
import { booksOnShelf, chaptersOnShelf, filterShelf, NO_FILTERS, sortShelf } from "@/app/lib/31-dig-deeper";
import { toWireAdditional } from "@/app/lib/search-v2/adapt";
import type { Piece } from "@/app/lib/search-v2/library";
import type { DegradedSource, FriendlySearchLane } from "@/app/lib/types/01-search";
import { letter, piece, purport, ranked, talk, verse } from "./helpers/library";

const line = (p: Piece) => toWireAdditional({ candidate: ranked(p), snippet: "…" });
const missing = (...lanes: FriendlySearchLane[]): DegradedSource[] =>
  lanes.map((source) => ({ source, reason: "temporarily unavailable" }));

describe("the warning", () => {
  it("names what was missing, and says that the passages are real", () => {
    expect(incompleteSearchWarning(missing("Search by meaning"))).toBe(
      "Search by meaning was not available this time. Every passage below is real, but some may be missing. Please search again.",
    );
    expect(incompleteSearchWarning(missing("Search by meaning", "Search by words", "Search by topic")))
      .toMatch(/^Search by meaning, search by words, and search by topic were not available/);
    expect(incompleteSearchWarning([])).toBe("");
  });

  it("does not alarm anybody when only the help of the topics is missing", () => {
    expect(incompleteSearchWarning(missing("Search by topic"))).toBe("");
  });
});

describe("speakers", () => {
  it("shows every name plainly, with one colon", () => {
    expect(transcriptSpeakerDisplay("Dr. Patel:")).toBe("Dr. Patel:");
    expect(transcriptSpeakerDisplay("Śrīla Prabhupāda · Dr. Patel")).toBe("Śrīla Prabhupāda: · Dr. Patel:");
  });

  it("travel with copied words, and a missing one is said", () => {
    const copy = (speaker: string | null, speakerUnidentified?: boolean) => buildPassageCopyText({
      type: "lecture", text: "What is mind?", speaker, speakerUnidentified, citation: "Lecture · 1975", url: null,
    });
    expect(copy("Dr. Patel")).toBe('Dr. Patel:\n\n"What is mind?"\n\n— Lecture · 1975');
    expect(copy(null)).toContain(UNIDENTIFIED_SPEAKER_NOTICE);
    expect(copy("Dr. Patel", true)).toContain(UNIDENTIFIED_SPEAKER_NOTICE);
  });

  it("are not claimed while searching", () => {
    expect(Object.values(SEARCH_PROGRESS_LABELS).join(" ")).not.toMatch(/his words/i);
  });
});

describe("the citation under a passage", () => {
  it("shows the medal and number of a verse", () => {
    expect(citationParts(line(verse("2/13")))).toEqual({
      medal: "Bg", num: "2.13", source: "Bhagavad-gītā As It Is",
    });
    expect(citeFor(line(verse("2/13")))).toBe("Bg. 2.13");
  });

  it("names a book by its short name and chapter, a talk by title, place and year", () => {
    expect(citationParts(line(piece())).medal).toBe("NoD");
    expect(citeFor(line(piece()))).toContain("The Nectar of Devotion, Chapter 11");
    expect(citeFor(line(talk()))).toBe("Śrīmad-Bhāgavatam 1.16.13 · Los Angeles · 1974");
  });
});

describe("the Dig Deeper shelf", () => {
  const sb = (canto: string, chapter: string, number: string) => verse(`${chapter}/${number}`, {
    id: `sb/${canto}/${chapter}/${number}/translation/piece-1`, book_id: "sb", book_title: "Śrīmad-Bhāgavatam",
    canto_id: `sb/${canto}`, chapter_id: `sb/${canto}/${chapter}`, part_number: chapter,
    cite: `SB ${canto}.${chapter}.${number}`,
  });
  const list = [
    letter({ part_date: "1972-03-15" }), talk({ part_date: "1975-05-01" }), piece(), sb("10", "2", "1"),
    sb("2", "9", "4"), sb("2", "9", "30"), purport("6/34"), talk({ part_date: "1968-01-01" }), verse("2/40"),
  ].map(line);
  const order = (rows: typeof list) => rows.map((r) => r.reference ?? r.date);

  it("keeps the answer's own order until book order is chosen", () => {
    expect(sortShelf(list, "best")).toEqual(list);
    const sorted = sortShelf(list, "book");
    expect(order(sorted).slice(0, 5)).toEqual(["BG 2.40", "BG 6.34", "SB 2.9.4", "SB 2.9.30", "SB 10.2.1"]);
    expect(sorted.slice(5).map((r) => r.date)).toEqual([null, "1968-01-01", "1975-05-01", "1972-03-15"]);
  });

  it("offers only books and chapters that are there", () => {
    expect(booksOnShelf(list)).toEqual(["Bhagavad-gītā As It Is", "Śrīmad-Bhāgavatam", "The Nectar of Devotion"]);
    expect(chaptersOnShelf(list, "Śrīmad-Bhāgavatam")).toEqual([
      { division: "Canto 2", chapter: "Chapter 9" }, { division: "Canto 10", chapter: "Chapter 2" },
    ]);
    expect(chaptersOnShelf(list, null)).toEqual([]);
  });

  it("filters by source, book, canto and chapter", () => {
    expect(filterShelf(list, NO_FILTERS)).toEqual(list);
    expect(filterShelf(list, { ...NO_FILTERS, source: "lecture" })).toHaveLength(2);
    expect(order(filterShelf(list, {
      source: "scripture", book: "Śrīmad-Bhāgavatam", division: "Canto 2", chapter: "Chapter 9",
    }))).toEqual(["SB 2.9.4", "SB 2.9.30"]);
  });
});

describe("the page", () => {
  it("builds one canonical address for a question", () => {
    expect(buildSearchHref("  what is the soul?  ")).toBe("/search?q=what%20is%20the%20soul%3F");
  });

  it("holds no trace of a model's title, and no link to the old database", () => {
    const view = readFileSync(join(process.cwd(), "app/components/results/01-narrative-response.tsx"), "utf8");
    expect(view).not.toMatch(/results\.(intro|suggestion|title)/);
    const pkg = readFileSync(join(process.cwd(), "package.json"), "utf8");
    expect(pkg).not.toContain("supabase");
  });
});
