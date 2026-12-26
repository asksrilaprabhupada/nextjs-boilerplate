/**
 * advanced.test.ts — The previous ācāryas' books: whose words, which filters,
 * and that the two shelves never mix. Every text here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAcharyaCopyText } from "@/app/lib/23-passage-copy";
import { advancedParams, buildAdvancedHref, readFilterChoice } from "@/app/lib/33-advanced-address";
import { fitsChoice, isFiltered, nameFits, openOptions, sameChoice } from "@/app/lib/34-advanced-filters";
import { buildShelf, commentaryPlaces, describe as who, knownChoice, sourcesFor } from "@/app/lib/search-v2/acharyas";
import { forgetShelf, runAdvancedSearch, type AdvancedInput } from "@/app/lib/search-v2/advanced";
import type { Piece } from "@/app/lib/search-v2/library";
import type { RerankInput, RerankOutcome } from "@/app/lib/search-v2/rerank";
import type { Understanding } from "@/app/lib/search-v2/understand";
import { NO_CHOICE, type FilterChoice } from "@/app/lib/types/02-advanced";
import { commentary, ownVerse, SHELF, shelfRow } from "./helpers/acharyas";
import { door } from "./helpers/library";

const choose = (over: Partial<FilterChoice>): FilterChoice => ({ ...NO_CHOICE, ...over });
const VISVANATHA = "visvanatha-cakravarti-thakura";

beforeEach(() => {
  forgetShelf();
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("whose words a passage holds", () => {
  it("gives a commentary to its commentator, and names its verse and translator", () => {
    expect(who(commentary("11/23/47"))).toMatchObject({
      acharya: "Śrīla Viśvanātha Cakravartī Ṭhākura",
      place: { before: "", title: "Sārārtha-darśinī", after: ", commentary on Śrīmad-Bhāgavatam 11.23.47" },
      translator: "HH Bhanu Swami", medal: "SB", number: "11.23.47",
    });
  });

  it("gives a verse to the book's author, never to its translator", () => {
    expect(who(ownVerse())).toMatchObject({
      acharya: "Śrīla Rūpa Gosvāmī", translator: "HH Bhanu Swami",
      place: { title: "Bhakti-rasāmṛta-sindhu", after: " 2.5.1" },
    });
  });

  it("says so when nobody is named", () => {
    expect(who(commentary("11/23/47", 1, { writer: "not named" })).acharya).toBe("Writer not named");
    expect(who(ownVerse({ book_author: null })).acharya).toBe("Writer not named");
  });

  it("warns where a verse and its commentary stand in one text", () => {
    const mixed = who(ownVerse({ book_id: "manah-siksa", book_title: "Manaḥ-śikṣā", book_author: "Raghunātha dāsa Gosvāmī", cite: "Manaḥ-śikṣā 1" }));
    expect(mixed.note).toContain("stand in one text");
    expect(mixed.place.after).toContain("with the commentary");
  });

  it("calls an attributed commentary attributed", () => {
    expect(who(commentary("11/23/47", 1, { writer: "Jīva Gosvāmī (attributed)" })).note).toContain("attributed to Śrīla Jīva Gosvāmī");
  });

  it("copies the words with their writer, place, translator and link", () => {
    const { acharya, place, translator, note, medal, number } = who(commentary("11/23/47"));
    const text = buildAcharyaCopyText({
      id: "x", acharya, place, translator, note, medal, number, text: "", parts: [], alsoIn: [],
      url: "https://books.example/sarartha", opens: "book",
    }, " [Made-up words.] ");
    expect(text).toBe('"[Made-up words.]"\n\n— Śrīla Viśvanātha Cakravartī Ṭhākura, Sārārtha-darśinī, commentary on Śrīmad-Bhāgavatam 11.23.47. Translated by HH Bhanu Swami.\nhttps://books.example/sarartha');
  });
});

describe("the shelf and its filters", () => {
  const shelf = buildShelf(SHELF);

  it("leaves out scripture inside a commentary, and notes nobody signed", () => {
    const keys = shelf.sources.map((s) => s.key);
    expect(keys).toContain("sb-visvanatha/11|commentary|Viśvanātha Cakravartī Ṭhākura");
    expect(keys).not.toContain("sb-visvanatha/11|translation|HH Bhanu Swami");
    expect(keys.some((key) => key.includes("introduction"))).toBe(false);
  });

  it("offers ācāryas in their order, and one line for all volumes of a work", () => {
    expect(shelf.filters.by.map((o) => o.id)).toEqual([
      "rupa-gosvami", "raghunatha-dasa-gosvami", "jiva-gosvami", VISVANATHA, "baladeva-vidyabhusana",
    ]);
    expect(shelf.filters.book.find((b) => b.id === "sb-visvanatha")?.name)
      .toBe("Sārārtha-darśinī, on Śrīmad-Bhāgavatam · 2 volumes");
    expect(shelf.filters.volumes).toBe(5);
  });

  it("joins choices in one filter with or, and filters with and", () => {
    const two = sourcesFor(shelf, choose({ by: ["jiva-gosvami", "baladeva-vidyabhusana"] }));
    expect(two).toEqual(["brs|commentary|Jīva Gosvāmī", "bg-baladeva|commentary|Baladeva Vidyābhūṣaṇa"]);
    expect(sourcesFor(shelf, choose({ by: [VISVANATHA], scripture: ["sb"] }))).toHaveLength(2);
    expect(sourcesFor(shelf, choose({ by: ["jiva-gosvami"], scripture: ["sb"] }))).toEqual([]);
  });

  it("offers only choices that lead somewhere beside the other filters", () => {
    const open = openOptions(shelf.filters, choose({ scripture: ["sb"], by: ["jiva-gosvami"] }), "by");
    expect([...open]).toEqual([VISVANATHA]);
    expect(fitsChoice(shelf.filters.fits[0], NO_CHOICE)).toBe(true);
  });

  it("drops ids the shelf does not know", () => {
    expect(knownChoice(shelf, choose({ by: ["nobody", "jiva-gosvami", "jiva-gosvami"], book: ["x"] })))
      .toEqual(choose({ by: ["jiva-gosvami"] }));
  });

  it("finds a name in any usual spelling", () => {
    expect(nameFits("Śrīla Viśvanātha Cakravartī Ṭhākura", "vishwanath chakra")).toBe(true);
    expect(nameFits("Kṛṣṇa-karṇāmṛta", "krishna")).toBe(true);
    expect(nameFits("Śrīla Jīva Gosvāmī", "rupa")).toBe(false);
  });

  it("knows where each ācārya explains a verse", () => {
    expect(commentaryPlaces("bg/2")).toEqual(["bg-visvanatha/2", "bg-baladeva/2", "bg-bhaktivinoda/2"]);
    expect(commentaryPlaces("cc/madhya/8")).toEqual([]);
  });
});

describe("the address of an Advanced page", () => {
  it("survives a round trip", () => {
    const choice = choose({ by: ["jiva-gosvami", "rupa-gosvami"], kind: ["commentary"] });
    const href = buildAdvancedHref("  what is rāga? ", choice);
    const params = new URL(href, "https://site.example").searchParams;
    expect(params.get("q")).toBe("what is rāga?");
    expect(sameChoice(readFilterChoice(params), choice)).toBe(true);
    expect(isFiltered(choice)).toBe(true);
    expect(`${advancedParams("mind")}`).toBe("q=mind");

    const second = new URL(buildAdvancedHref("mind? soul?", choice, { part: 2 }), "https://site.example").searchParams;
    expect(second.get("part")).toBe("2");
    expect(sameChoice(readFilterChoice(second), choice)).toBe(true);
  });

  it("reads only ids, each once, and never an endless list", () => {
    const many = Array.from({ length: 200 }, (_, i) => `by=a${i}`).join("&");
    expect(readFilterChoice(new URLSearchParams("by=x|y&by='&by=ok&by=ok&kind=")).by).toEqual(["ok"]);
    expect(readFilterChoice(new URLSearchParams(many)).by).toHaveLength(60);
  });
});

describe("a search in the ācāryas' books", () => {
  const PIECES: Piece[] = [commentary("11/23/47", 1), commentary("11/23/47", 3), ownVerse()];
  const [FIRST, THIRD, VERSE] = PIECES.map((p) => p.id);
  const byId = new Map(PIECES.map((p) => [p.id, p]));
  const found = (...ids: string[]) => ids.map((id, i) => ({ question: 1, id, points: 10 - i }));
  const ANSWERS = {
    read_shelf: SHELF,
    search_meaning: found(THIRD, VERSE),
    search_words: found(FIRST, THIRD),
    search_tags: [],
    find_commentaries: [{ id: FIRST }],
    read_pieces: (args: Record<string, unknown>) => (args.ids as string[]).flatMap((id) => byId.get(id) ?? []),
  };
  const UNDERSTOOD: Understanding = {
    corrected: null, understandingTags: ["mind"], practiceTags: [], failure: null, tagListMissing: false,
    usage: { attempts: 1, promptTokens: 1, outputTokens: 1, durationMs: 1 },
  };
  const inOrder = async ({ candidates }: RerankInput): Promise<RerankOutcome> => ({
    ranked: candidates.map((c, i) => ({ ...c, rerankScore: 0.9 - i / 10 })),
    reranked: true, model: "test", documentCount: candidates.length, providerCallCount: 1,
    providerResponseCount: 1, degradedReason: null,
  } as unknown as RerankOutcome);
  const search = (query: string, over: Partial<AdvancedInput> = {}, answers: Parameters<typeof door>[0] = ANSWERS) => {
    const db = door(answers);
    const out = runAdvancedSearch({
      db, query, requestId: "r1", choice: NO_CHOICE,
      understand: async () => UNDERSTOOD, embed: async (texts) => texts.map(() => [0.1, 0.2]), rerank: inOrder, ...over,
    });
    return { db, out };
  };

  it("asks only the ācāryas' shelf, and only its named sources", async () => {
    const { db, out } = search("how to control the mind");
    await out;
    const searches = db.calls.filter((c) => c.fn.startsWith("search_"));
    expect(searches.length).toBeGreaterThanOrEqual(3);
    for (const call of searches) {
      expect(call.args.which).toBe("acharyas");
      expect(call.args.only_from).toEqual(sourcesFor(buildShelf(SHELF), NO_CHOICE));
    }
  });

  it("puts the parts of one commentary on one card, in reading order, with the gap shown", async () => {
    const { passages, degraded, query } = await search("how to control the mind").out;
    expect(query).toBe("how to control the mind");
    expect(degraded).toBe(false);
    expect(passages).toHaveLength(2);
    const card = passages.find((p) => p.acharya.includes("Viśvanātha"))!;
    expect(card.parts.map((part) => part.gap)).toEqual([false, true]);
    expect(card.parts[0].text).toContain("part 1");
    expect(card).toMatchObject({ url: "https://books.example/sarartha", opens: "book" });
  });

  it("keeps the search itself to the chosen filters", async () => {
    const { db, out } = search("mind", { choice: choose({ by: ["rupa-gosvami", "not-there"] }) });
    const { chosen } = await out;
    expect(chosen).toEqual(choose({ by: ["rupa-gosvami"] }));
    expect(db.calls.find((c) => c.fn === "search_words")?.args.only_from).toEqual(["brs|translation|HH Bhanu Swami"]);
  });

  it("puts the commentary on a verse the visitor names first", async () => {
    const { db, out } = search("SB 11.23.47");
    const { passages } = await out;
    expect(db.calls.find((c) => c.fn === "find_commentaries")?.args.places).toContain("sb-visvanatha/11/23");
    expect(passages[0].place.after).toContain("11.23.47");
  });

  it("answers filters that exclude each other without searching", async () => {
    const { db, out } = search("mind", { choice: choose({ by: ["jiva-gosvami"], scripture: ["sb"] }) });
    expect(await out).toMatchObject({ passages: [], degraded: false });
    expect(db.calls.map((c) => c.fn)).toEqual(["read_shelf"]);
  });

  it("reads the list of books once, from the nearest place", async () => {
    const shelfRows = vi.fn(async () => SHELF);
    const first = search("mind", { shelfRows });
    await first.out;
    const second = search("mind", { shelfRows });
    await second.out;
    expect(shelfRows).toHaveBeenCalledTimes(1);
    expect([...first.db.calls, ...second.db.calls].some((c) => c.fn === "read_shelf")).toBe(false);
  });

  it.each([
    ["is missing", new Error("57014")],
    ["is empty", []],
  ])("fails honestly when the list of books %s", async (_name, rows) => {
    await expect(search("mind", {}, { ...ANSWERS, read_shelf: rows }).out).rejects.toMatchObject({ status: 503 });
  });

  it("never shows a passage from outside the chosen books, whatever the library sends", async () => {
    const stranger = commentary("11/23/48", 1, { writer: "Somebody Else" });
    const answers = { ...ANSWERS, search_words: found(stranger.id, FIRST), read_pieces: (args: Record<string, unknown>) =>
      (args.ids as string[]).flatMap((id) => (id === stranger.id ? stranger : byId.get(id) ?? [])) };
    const { passages } = await search("mind", {}, answers).out;
    expect(passages.some((p) => p.acharya.includes("Somebody"))).toBe(false);
  });

  it("names a missing part of the search", async () => {
    const { passages, degraded, degradedSources } = await search("mind", {}, { ...ANSWERS, search_words: new Error("57014") }).out;
    expect(passages.length).toBeGreaterThan(0);
    expect(degraded).toBe(true);
    expect(degradedSources.map((s) => s.source)).toContain("Search by words");
  });

  it("knows one row of the shelf from another", () => {
    expect(buildShelf([shelfRow(), shelfRow({ pieces: 3 })]).filters.fits).toHaveLength(1);
  });
});
