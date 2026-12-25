/** The previous ācāryas on one verse: found in every edition, joined, and never called his. */
import { describe, expect, it } from "vitest";
import { commentariesOn, placeAndVerse } from "@/app/lib/36-verse-commentaries";
import { verseNumberOf } from "@/app/lib/30-verse";
import { commentary } from "./helpers/acharyas";
import { door } from "./helpers/library";

const CTX = { requestId: "r1", stage: "verse-commentaries" };
const parts = [commentary("10/14/8", 2), commentary("10/14/8", 1)];
const library = (found: { id: string }[]) =>
  door({ find_commentaries: found, read_pieces: ({ ids }) => parts.filter((p) => (ids as string[]).includes(p.id)) });

describe("the commentaries on a verse", () => {
  it("reads the place and the verse from the address", () => {
    expect(placeAndVerse("bg/2/13")).toEqual({ place: "bg/2", verse: "13" });
    expect(placeAndVerse("bg/1/16-18")).toEqual({ place: "bg/1", verse: "16" });
    expect(placeAndVerse("iso/1")).toEqual({ place: "iso", verse: "1" });
    expect(placeAndVerse("iso/invocation")).toBeNull();
  });

  it("joins the parts of one commentary in reading order and names its writer and book", async () => {
    const db = library(parts);
    const found = await commentariesOn(db, "sb/10/14/8", CTX);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      acharya: "Śrīla Viśvanātha Cakravartī Ṭhākura",
      book: { title: "Sārārtha-darśinī" },
      translator: "HH Bhanu Swami",
      goesOn: false,
      opens: "book",
    });
    expect(found[0].paragraphs.map((p) => p.match(/part (\d)/)?.[1])).toEqual(["1", "2"]);
    expect(db.calls[0].args).toMatchObject({ verse: "8", places: expect.arrayContaining(["sb-visvanatha/10/14"]) });
  });

  it("keeps the lines of a verse inside its paragraph", async () => {
    const one = { ...parts[0], body: "It is said:\n\nfirst line of a verse\nsecond line of it\n\nSo it is." };
    const [found] = await commentariesOn(door({ find_commentaries: [one], read_pieces: [one] }), "sb/10/14/8", CTX);
    expect(found.paragraphs).toEqual(["It is said:", "first line of a verse\nsecond line of it", "So it is."]);
  });

  it("asks each edition by itself when long commentaries fill the list", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: i === 59 ? parts[0].id : `other-${i}` }));
    const db = door({
      find_commentaries: ({ places }) => ((places as string[]).length > 1 || (places as string[])[0].startsWith("sb-visvanatha") ? many : []),
      read_pieces: parts,
    });
    const [one] = await commentariesOn(db, "sb/10/14/8", CTX);
    expect(db.calls.filter((c) => c.fn === "find_commentaries")).toHaveLength(6);
    expect(one.goesOn).toBe(true);
  });

  it("asks nothing where no edition explains the scripture", async () => {
    const db = library([]);
    expect(await commentariesOn(db, "cc/adi/1/1", CTX)).toEqual([]);
    expect(db.calls).toHaveLength(0);
  });

  it("is an error, not an empty list, when the library does not answer", async () => {
    await expect(commentariesOn(door({ find_commentaries: new Error("57014") }), "bg/2/13", CTX)).rejects.toThrow();
  });
});

describe("the number on the buttons to the next verse and the one before", () => {
  it("is read from the address", () => {
    expect(verseNumberOf("bg/6/5")).toBe("6.5");
    expect(verseNumberOf("bg/1/16-18")).toBe("1.16–18");
    expect(verseNumberOf("cc/madhya/8/128")).toBe("8.128");
    expect(verseNumberOf("iso/invocation")).toBe("");
  });
});
