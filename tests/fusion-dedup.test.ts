/** Joining the searches, and collapsing only what is really the same text. */
import { describe, expect, it } from "vitest";
import { dedupeCandidates } from "@/app/lib/search-v2/dedup";
import { fuse } from "@/app/lib/search-v2/fusion";
import { candidate, letter, piece, purport, verse } from "./helpers/library";

describe("joining the lists", () => {
  it("keeps every piece that any search found", () => {
    const joined = fuse([
      { name: "meaning", weight: 1, ids: ["a", "b"] },
      { name: "words", weight: 1, ids: ["c"] },
      { name: "tags", weight: 0.5, ids: ["d"] },
    ]);
    expect(joined.map((p) => p.id).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("lifts what several searches agree on", () => {
    const joined = fuse([
      { name: "meaning", weight: 1, ids: ["only-meaning", "both"] },
      { name: "words", weight: 1, ids: ["only-words", "both"] },
    ]);
    expect(joined[0].id).toBe("both");
    expect(joined[0].foundBy.map((f) => f.list)).toEqual(["meaning", "words"]);
    expect(joined[0].points).toBeCloseTo(2 / 62);
  });

  it("does not let tags outrank the visitor's own words", () => {
    const joined = fuse([
      { name: "tags", weight: 0.5, ids: ["tagged"] },
      { name: "words", weight: 1, ids: ["worded"] },
    ]);
    expect(joined.map((p) => p.id)).toEqual(["worded", "tagged"]);
  });
});

describe("the same text twice", () => {
  const TEXT = "[A made-up paragraph that is long enough to be compared, about steadiness in practice and a peaceful mind.]";

  it("collapses copies and remembers where else the text stands", () => {
    const { candidates } = dedupeCandidates([
      candidate(piece({ id: "ssr/1/piece-1", body: TEXT })),
      candidate(piece({ id: "nod/9/piece-4", body: `  ${TEXT.toUpperCase()} ` })),
    ]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].alternates).toHaveLength(1);
  });

  it("keeps two paragraphs of one purport", () => {
    expect(dedupeCandidates([candidate(purport("6/34", 1)), candidate(purport("6/34", 2))]).candidates).toHaveLength(2);
  });

  it("keeps a verse beside its purport, and letters to two people", () => {
    expect(dedupeCandidates([
      candidate(verse("6/34", { translation: TEXT })),
      candidate(purport("6/34", 1, { body: TEXT })),
    ]).candidates).toHaveLength(2);
    expect(dedupeCandidates([
      candidate(letter({ id: "a", body: TEXT, part_sent_to: "One" })),
      candidate(letter({ id: "b", body: TEXT, part_sent_to: "Two" })),
    ]).candidates).toHaveLength(2);
  });

  it("never touches a verse the visitor named", () => {
    const { candidates } = dedupeCandidates([
      candidate(verse("2/13", { translation: TEXT }), 0, true),
      candidate(verse("2/14", { translation: TEXT })),
    ]);
    expect(candidates).toHaveLength(2);
  });
});
