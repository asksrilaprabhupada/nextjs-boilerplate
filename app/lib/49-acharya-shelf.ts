/**
 * 49-acharya-shelf.ts — The previous ācāryas' side of Dig Deeper: its filters and its order
 *
 * Whose words a text holds, which book it is and what it explains was decided on
 * the server (search-v2/acharyas.ts) and comes with each passage as `fit`. Only
 * canto and chapter are read here, out of the verse's own number: "10.47.33"
 * is Canto 10, Chapter 47. How filters work together is in 48-shelf-filters.ts.
 */
import type { Facet, Path } from "@/app/lib/48-shelf-filters";
import type { AdvancedFilters, AdvancedPassage } from "@/app/lib/types/02-advanced";

/** "10.47.33-35" → [10, 47, 33]. */
const numbersOf = (p: AdvancedPassage): number[] =>
  (p.number ?? "").split(".").map((part) => parseInt(part, 10)).filter(Number.isFinite);

/** The scripture a passage belongs to, and where in it. */
function placeIn(p: AdvancedPassage, scripture: string, name: string): Path {
  const parts = numbersOf(p);
  if (scripture === "sb" && parts.length === 3) return [name, `Canto ${parts[0]}`, `Chapter ${parts[1]}`];
  if (scripture === "bg" && parts.length === 2) return [name, `Chapter ${parts[0]}`];
  if (scripture === "vs" && parts.length === 3) return [name, `Adhyāya ${parts[0]}`, `Pāda ${parts[1]}`];
  if (scripture === "up") return [name, p.place.title];
  return [name];
}

export interface AcharyaShelfSide {
  facets: readonly Facet<AdvancedPassage>[];
  /** All commentaries on one verse stand together; then the ācāryas' own books. */
  bookOrder: (a: AdvancedPassage, b: AdvancedPassage) => number;
}

export function acharyaSide(filters: AdvancedFilters): AcharyaShelfSide {
  const list = (options: readonly { id: string; name: string }[]) => {
    const names = new Map(options.map((o, i) => [o.id, { name: o.name, at: i }]));
    return {
      name: (id: string) => names.get(id)?.name ?? id,
      at: (id: string | undefined) => names.get(id ?? "")?.at ?? options.length,
    };
  };
  const by = list(filters.by);
  const books = list(filters.book);
  const scriptures = list(filters.scripture);
  const kinds = list(filters.kind);
  const byNumber = (a: AdvancedPassage, b: AdvancedPassage): number => {
    const [x, y] = [numbersOf(a), numbersOf(b)];
    const at = x.findIndex((n, i) => n !== y[i]);
    return at === -1 ? x.length - y.length : x[at] - (y[at] ?? -1);
  };
  const byScripture = (a: AdvancedPassage, b: AdvancedPassage): number =>
    scriptures.at(a.fit?.scripture) - scriptures.at(b.fit?.scripture)
    || (a.fit?.scripture === "none" ? books.at(a.fit.book) - books.at(b.fit?.book) : 0)
    || (a.fit?.scripture === "up" ? a.place.title.localeCompare(b.place.title, "en") : 0)
    || byNumber(a, b)
    || by.at(a.fit?.by[0]) - by.at(b.fit?.by[0]);

  return {
    bookOrder: byScripture,
    facets: [
      // A passage of an answer from before 26 December 2026 has no `fit`: its own name is enough here.
      { id: "by", name: "Ācārya", find: "Find an ācārya", of: (p) => p.fit?.by.map((id) => [by.name(id)]) ?? [[p.acharya]] },
      {
        id: "scripture", name: "Scripture", order: byScripture,
        of: (p) => (p.fit ? [placeIn(p, p.fit.scripture, scriptures.name(p.fit.scripture))] : []),
      },
      {
        // Here a book counts as one, however many volumes it has.
        id: "book", name: "Book", find: "Find a book",
        of: (p) => (p.fit ? [[books.name(p.fit.book).replace(/ · \d+ volumes$/, "")]] : []),
      },
      {
        id: "kind", name: "Kind", order: (a, b) => kinds.at(a.fit?.kind) - kinds.at(b.fit?.kind),
        of: (p) => (p.fit ? [[kinds.name(p.fit.kind)]] : []),
      },
      { id: "translator", name: "Translator", of: (p) => (p.translator ? [[p.translator]] : []) },
    ],
  };
}
