/**
 * fusion.ts — Joining the searches into one list.
 *
 *     points(piece) = Σ over the lists that found it [ weight ÷ (k + place) ]
 *
 * The searches measure different things (nearness of meaning, rarity of words,
 * shared topic), so their scores cannot be compared; their ORDER can. One pass
 * over every list at once: a piece found by several searches rises, and nothing
 * found by any of them is hidden by another.
 */
import { SEARCH_CONFIG } from "@/app/lib/search-v2/config";

/** One search's answer: piece ids, best first. */
export interface RankedList {
  name: string;
  weight: number;
  ids: string[];
}

export interface FusedPiece {
  id: string;
  points: number;
  /** Which searches found it, and at what place. Answers "why is this here?". */
  foundBy: { list: string; place: number }[];
}

export function fuse(lists: RankedList[], k: number = SEARCH_CONFIG.rrfK): FusedPiece[] {
  const byId = new Map<string, FusedPiece>();
  for (const list of lists) {
    const seen = new Set<string>();
    for (const id of list.ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const place = seen.size;
      const entry = byId.get(id) ?? { id, points: 0, foundBy: [] };
      entry.points += list.weight / (k + place);
      entry.foundBy.push({ list: list.name, place });
      byId.set(id, entry);
    }
  }
  // Equal points: found by more searches first, then by id, so that the same
  // question always gives the same page.
  return [...byId.values()].sort(
    (a, b) => b.points - a.points || b.foundBy.length - a.foundBy.length || (a.id < b.id ? -1 : 1),
  );
}
