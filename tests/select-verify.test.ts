/** What is shown in full, what goes to Dig Deeper, and the word-for-word check. */
import { describe, expect, it, vi } from "vitest";
import { MAIN_TIER_MAX, selectPassages } from "@/app/lib/search-v2/select";
import { isVerbatim, readAndVerify } from "@/app/lib/search-v2/verify";
import { door, letter, paragraph, piece, purport, ranked, talk, verse } from "./helpers/library";

const ids = (list: { passage_key: string }[]) => list.map((c) => c.passage_key);

describe("the main list and Dig Deeper", () => {
  it("loses nothing: twenty in full, every other passage as a citation, in the same order", () => {
    const all = Array.from({ length: 140 }, (_, i) => ranked(piece({ id: `nod/${i}/piece-1` }), 1 - i / 200));
    const { main, additional } = selectPassages(all);
    expect(main).toHaveLength(MAIN_TIER_MAX);
    expect([...ids(main), ...ids(additional)]).toEqual(ids(all));
  });

  it("puts a verse the visitor named first, wherever it was ranked", () => {
    const all = [
      ...Array.from({ length: 30 }, (_, i) => ranked(piece({ id: `nod/${i}/piece-1` }))),
      ranked(verse("2/13"), 0.01, true),
    ];
    expect(ids(selectPassages(all).main)[0]).toBe("bg/2/13/translation/piece-1");
  });

  it("gives one verse one card, and does not list again what the card shows", () => {
    const out = selectPassages([
      ranked(verse("2/13")), ranked(purport("2/13", 1)), ranked(purport("2/13", 2)), ranked(verse("2/20")),
    ]);
    expect(ids(out.main)).toEqual(["bg/2/13/translation/piece-1", "bg/2/20/translation/piece-1"]);
    expect(out.additional).toEqual([]);
    expect(out.shownInside).toBe(2);
  });

  it("keeps the rest of a purport in Dig Deeper when one paragraph is the card", () => {
    const out = selectPassages([ranked(purport("2/13", 2)), ranked(purport("2/13", 1)), ranked(verse("2/13"))]);
    expect(ids(out.main)).toEqual(["bg/2/13/purport/piece-2"]);
    expect(ids(out.additional)).toEqual(["bg/2/13/purport/piece-1", "bg/2/13/translation/piece-1"]);
  });

  it("leaves out a letter that cannot say to whom and when", () => {
    const out = selectPassages([ranked(letter()), ranked(letter({ id: "x", part_sent_to: null }))]);
    expect(out.main).toHaveLength(1);
    expect(out.unlabellable).toBe(1);
  });
});

describe("word for word", () => {
  it("forgives spaces and the shape of quotes, and nothing else", () => {
    const source = [paragraph({ body: "He said, “I am  the soul” – not the body." })];
    expect(isVerbatim(piece({ body: 'He said, "I am the soul" - not the body.', paragraphs: source }))).toBe(true);
    expect(isVerbatim(piece({ body: "He said, “I am the self” – not the body.", paragraphs: source }))).toBe(false);
    expect(isVerbatim(piece({ body: "Something.", paragraphs: null }))).toBe(false);
  });

  it("accepts a speaker's name before his own words only", () => {
    const paragraphs = [
      paragraph({ body: "What is the soul?", speaker: "Devotee", speaker_from: "printed" }),
      paragraph({ body: "The soul is eternal.", speaker: "Prabhupāda", speaker_from: "printed", by_prabhupada: true }),
      paragraph({ body: "Very nice.", speaker: "Guest", speaker_from: "unknown" }),
    ];
    const said = (body: string) => isVerbatim(talk({ body, paragraphs }));
    expect(said("Devotee: What is the soul?\n\nŚrīla Prabhupāda: The soul is eternal.\n\n(speaker not sure): Very nice.")).toBe(true);
    expect(said("Śrīla Prabhupāda: What is the soul?")).toBe(false);
    expect(said("Guest: Very nice.")).toBe(false);
  });

  it("knows his name before a sound note, which the library does not count as his words", () => {
    const note = (speaker: string, body: string) => paragraph({ body, speaker, speaker_from: "printed", by_prabhupada: false });
    const said = (body: string, ...paragraphs: ReturnType<typeof note>[]) => isVerbatim(talk({ body, paragraphs }));
    expect(said("Devotee: Yes.\n\nŚrīla Prabhupāda: [japa] [break]", note("Devotee", "Yes."), note("Prabhupāda", "[japa] [break]"))).toBe(true);
    // Another person whose name only begins like his keeps the printed name.
    expect(said("Prabhupāda (4): [Hindi]", note("Prabhupāda (4)", "[Hindi]"))).toBe(true);
    expect(said("Śrīla Prabhupāda: [Hindi]", note("Prabhupāda (4)", "[Hindi]"))).toBe(false);
    expect(said("Śrīla Prabhupāda: [Hindi]", note("Devotee", "[Hindi]"))).toBe(false);
  });

  it("compares an ācārya's own translation with its paragraph when the verse has none", () => {
    const own = (body: string) => verse("2/13", { translation: null, body: "[His own rendering.]", paragraphs: [paragraph({ body })] });
    expect(isVerbatim(own("[His own rendering.]"))).toBe(true);
    expect(isVerbatim(own("[Another rendering.]"))).toBe(false);
    expect(isVerbatim(verse("2/13", { translation: null, body: "[His own rendering.]" }))).toBe(false);
    expect(isVerbatim(verse("2/13", { translation: "[Another.]", body: "[His own rendering.]", paragraphs: [paragraph({ body: "[His own rendering.]" })] }))).toBe(false);
  });

  it("shows a long translation whole, though it is searched in parts", async () => {
    const whole = "[First half of a long translation.] [Second half of it.]";
    const part = verse("2/13", { translation: whole, body: "[Second half of it.]" });
    const { verified } = await readAndVerify(door({ read_pieces: [part] }), [ranked(part)], "r1");
    expect(verified[0].text).toBe(whole);
  });

  it("drops what changed or no longer matches, and says so", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const good = verse("2/13");
    const tampered = piece({ id: "nod/1/piece-1", paragraphs: [paragraph({ body: "Other words." })] });
    const gone = piece({ id: "nod/2/piece-1" });
    const out = await readAndVerify(
      door({ read_pieces: [good, tampered] }),
      [ranked(good), ranked(tampered), ranked(gone)],
      "r1",
    );
    expect(ids(out.verified.map((v) => v.candidate))).toEqual([good.id]);
    expect(out.dropped).toEqual([
      { passageKey: tampered.id, reason: "not_verbatim" },
      { passageKey: gone.id, reason: "not_found" },
    ]);
    log.mockRestore();
  });
});
