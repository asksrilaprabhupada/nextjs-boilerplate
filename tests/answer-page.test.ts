/** What the answer page says: warnings, copies and citations. */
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
import { toWirePassage } from "@/app/lib/search-v2/adapt";
import type { Piece } from "@/app/lib/search-v2/library";
import type { DegradedSource, FriendlySearchLane } from "@/app/lib/types/01-search";
import { piece, ranked, talk, verse } from "./helpers/library";

const line = (p: Piece) => toWirePassage({ piece: p, text: p.body, purport: null, candidate: ranked(p) });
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

describe("the page", () => {
  it("builds one canonical address for a question", () => {
    expect(buildSearchHref("  what is the soul?  ")).toBe("/search?q=what%20is%20the%20soul%3F");
    expect(buildSearchHref("mind? soul?", { part: 2 })).toBe("/search?q=mind%3F%20soul%3F&part=2");
    expect(buildSearchHref("mind? soul?", { one: true })).toBe("/search?q=mind%3F%20soul%3F&one=1");
  });

  it("holds no trace of a model's title, and no link to the old database", () => {
    const view = readFileSync(join(process.cwd(), "app/components/results/01-narrative-response.tsx"), "utf8");
    expect(view).not.toMatch(/results\.(intro|suggestion|title)/);
    const pkg = readFileSync(join(process.cwd(), "package.json"), "utf8");
    expect(pkg).not.toContain("supabase");
  });
});
