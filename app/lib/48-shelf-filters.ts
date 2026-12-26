/**
 * 48-shelf-filters.ts — The rules of the filters in Dig Deeper
 *
 * Works for both sides: 31-dig-deeper.ts says which filters Śrīla Prabhupāda's
 * passages have, 49-acharya-shelf.ts which ones the previous ācāryas' have. The
 * passages are in the browser already, so a tick asks no server.
 *
 * A filter sorts passages by PATHS, from the broad to the fine: a book, its
 * canto, its chapter. Whoever ticks a canto gets all of its chapters. Several
 * ticks in one filter mean "or"; two filters mean "and".
 *
 * Pure: no browser, no React.
 */

export type Path = readonly string[];

export interface Facet<P> {
  id: string;
  /** What stands on the page: "Book". */
  name: string;
  /** Where a passage belongs. Empty when this filter says nothing about it. */
  of: (passage: P) => readonly Path[];
  /** The order of the choices. Without it, what was found most stands first. */
  order?: (a: P, b: P) => number;
  /** Short choices that fit side by side: years. */
  look?: "pills";
  /** The words in the box that finds a choice by its name, for a filter that can be long. */
  find?: string;
  /** How a chosen one is called above the passages. Without it, its whole path. */
  chip?: (path: Path) => string;
}

/** The ticked choices of each filter, by their keys. A filter that is not there: all. */
export type ShelfChoice = Readonly<Record<string, readonly string[]>>;

export const NO_SHELF_CHOICE: ShelfChoice = {};

const STEP = " › ";
export const keyOf = (path: Path): string => path.join(STEP);
const pathOf = (key: string): Path => key.split(STEP);
/** Is this the chosen place, or one inside it? */
const within = (key: string, chosen: string): boolean => key === chosen || key.startsWith(chosen + STEP);

export const isChosen = (choice: ShelfChoice): boolean => Object.values(choice).some((keys) => keys.length > 0);

/** Does a passage fit what is ticked? `but` leaves one filter out of the question. */
export function fitsShelf<P>(passage: P, facets: readonly Facet<P>[], choice: ShelfChoice, but?: string): boolean {
  return facets.every((facet) => {
    const keys = choice[facet.id] ?? [];
    return keys.length === 0 || facet.id === but
      || facet.of(passage).some((path) => keys.some((key) => within(keyOf(path), key)));
  });
}

export interface ShelfOption {
  key: string;
  name: string;
  /** How many passages a tick would show, beside what the other filters say. */
  count: number;
  /** The finer choices inside it. */
  inside: ShelfOption[];
}

interface Counted extends ShelfOption { all: number; inside: Counted[] }

/**
 * The choices of one filter, with their numbers. Their order comes from the whole
 * list, never from what is ticked, so that nothing changes its place under the finger.
 */
export function optionsOf<P>(list: readonly P[], facet: Facet<P>, facets: readonly Facet<P>[] = [], choice: ShelfChoice = NO_SHELF_CHOICE): ShelfOption[] {
  const top: Counted[] = [];
  const known = new Map<string, Counted>();
  for (const passage of facet.order ? [...list].sort(facet.order) : list) {
    const fits = fitsShelf(passage, facets, choice, facet.id);
    const met = new Set<Counted>();
    for (const path of facet.of(passage)) {
      let row = top;
      path.forEach((name, i) => {
        const key = keyOf(path.slice(0, i + 1));
        let option = known.get(key);
        if (!option) {
          option = { key, name, count: 0, all: 0, inside: [] };
          known.set(key, option);
          row.push(option);
        }
        met.add(option);
        row = option.inside;
      });
    }
    for (const option of met) {
      option.all += 1;
      if (fits) option.count += 1;
    }
  }
  return tidy(top, !facet.order);
}

function tidy(options: Counted[], mostFirst: boolean): ShelfOption[] {
  if (mostFirst) options.sort((a, b) => b.all - a.all || a.name.localeCompare(b.name, "en"));
  return options.map(({ key, name, count, inside }) => {
    const finer = tidy(inside, mostFirst);
    // One place only, with nothing to choose inside it, is no choice.
    return { key, name, count, inside: finer.length === 1 && finer[0].inside.length === 0 ? [] : finer };
  });
}

/** The filters that offer a choice for this list. One where everything is the same is left out. */
export function usefulFacets<P>(list: readonly P[], facets: readonly Facet<P>[]): Facet<P>[] {
  return facets.filter((facet) => {
    const options = optionsOf(list, facet);
    return options.length > 1 || options.some((option) => option.inside.length > 0)
      || (options.length === 1 && options[0].count < list.length);
  });
}

/** "part": something inside it is ticked. */
export type Tick = "on" | "part" | "off";

export function tickOf(choice: ShelfChoice, facet: string, key: string): Tick {
  const keys = choice[facet] ?? [];
  if (keys.includes(key)) return "on";
  return keys.some((k) => within(k, key)) ? "part" : "off";
}

/**
 * One press. A canto takes the place of its book, a book the place of its cantos:
 * the last press says how fine the choice is.
 */
export function press(choice: ShelfChoice, facet: string, key: string): ShelfChoice {
  const keys = choice[facet] ?? [];
  const next = keys.includes(key)
    ? keys.filter((k) => k !== key)
    : [...keys.filter((k) => !within(k, key) && !within(key, k)), key];
  const { [facet]: _before, ...others } = choice;
  return next.length > 0 ? { ...others, [facet]: next } : others;
}

export interface Chosen { facet: string; key: string; name: string }

/** Everything that is ticked, in the order of the filters. */
export function chosenOf<P>(facets: readonly Facet<P>[], choice: ShelfChoice): Chosen[] {
  return facets.flatMap((facet) => (choice[facet.id] ?? []).map((key) => {
    const path = pathOf(key);
    return { facet: facet.id, key, name: facet.chip?.(path) ?? path.join(" · ") };
  }));
}
