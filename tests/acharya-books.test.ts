/**
 * acharya-books.test.ts — The lists in the writers' windows fit their numbers,
 * and together they name every book of the previous ācāryas' shelf
 */
import { describe, expect, it } from "vitest";
import { ACHARYA_VOLUMES } from "@/app/components/cinematic/18-books-tab";
import { SUN } from "@/app/components/cinematic/30-books-sunrise";
import { ACHARYA_BOOKS, OTHER_SCHOOLS, OTHER_WRITERS, WITHOUT_A_NAME, type LibraryBook } from "@/app/lib/35-ask-page";

const EVERYONE = [...ACHARYA_BOOKS, ...OTHER_WRITERS, ...OTHER_SCHOOLS, WITHOUT_A_NAME];
const nameOf = (book: LibraryBook) => (typeof book === "string" ? book : book[0]);
const volumesOf = (book: LibraryBook) => (typeof book === "string" ? 1 : book[1]);

describe("the books of the previous ācāryas", () => {
  it.each(EVERYONE.map((writer) => [writer.name, writer] as const))("%s: the list adds up to the number shown", (_, writer) => {
    const books = writer.parts.flatMap((part) => part.books);
    expect(books.reduce((sum, book) => sum + volumesOf(book), 0)).toBe(writer.volumes);
  });

  it("names no book twice in one list", () => {
    for (const { name, parts } of EVERYONE) {
      for (const part of parts) {
        const names = part.books.map(nameOf);
        expect(new Set(names).size, name).toBe(names.length);
      }
    }
  });

  it("names 29 writers, each of them once", () => {
    const names = [...ACHARYA_BOOKS, ...OTHER_WRITERS, ...OTHER_SCHOOLS].map((writer) => writer.name);
    expect(names).toHaveLength(29);
    expect(new Set(names).size).toBe(29);
  });

  it("names every book: counted once each, they are the total at the top", () => {
    const volumes = new Map<string, number>();
    for (const book of EVERYONE.flatMap(({ parts }) => parts.flatMap((part) => part.books))) {
      // A book with several writers stands under each of them, always with the same volumes.
      expect(volumes.get(nameOf(book)) ?? volumesOf(book), nameOf(book)).toBe(volumesOf(book));
      volumes.set(nameOf(book), volumesOf(book));
    }
    expect([...volumes.values()].reduce((sum, n) => sum + n, 0)).toBe(ACHARYA_VOLUMES);
  });

  it("lights one flame for every book, the last one when the number stands", () => {
    const flames = SUN.flat();
    expect(flames).toHaveLength(ACHARYA_VOLUMES);
    expect(flames.map((flame) => flame.at)).toEqual([...flames.map((flame) => flame.at)].sort((a, b) => a - b));
    expect(new Set(flames.map((flame) => flame.at)).size).toBe(ACHARYA_VOLUMES);
  });
});
