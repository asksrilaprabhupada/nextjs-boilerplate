/**
 * acharya-books.test.ts — The lists in the ācāryas' windows fit their numbers
 */
import { describe, expect, it } from "vitest";
import { ACHARYA_BOOKS, OTHER_WRITERS } from "@/app/lib/35-ask-page";

describe("the books of the previous ācāryas", () => {
  it.each(ACHARYA_BOOKS.map((a) => [a.name, a] as const))("%s: the list adds up to the number on the card", (_, acharya) => {
    const books = acharya.parts.flatMap((part) => part.books);
    const volumes = books.reduce<number>((sum, book) => sum + (typeof book === "string" ? 1 : book[1]), 0);
    expect(volumes).toBe(acharya.volumes);
  });

  it("names no book twice in one list", () => {
    for (const { name, parts } of ACHARYA_BOOKS) {
      for (const part of parts) {
        const names = part.books.map((book) => (typeof book === "string" ? book : book[0]));
        expect(new Set(names).size, name).toBe(names.length);
      }
    }
  });

  it("names each of the other writers once", () => {
    const names = [...OTHER_WRITERS.oneBookEach, ...OTHER_WRITERS.otherSchools.map(([name]) => name)];
    expect(new Set(names).size).toBe(17);
  });
});
