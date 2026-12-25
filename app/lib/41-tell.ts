/**
 * 41-tell.ts — The page tells the visit book what happens to an answer
 *
 * Browser code. Three things are told, each in one tiny message that nobody
 * waits for: a page was opened, an answer came onto the screen (and how far down
 * it was read), and a passage was opened, copied or read in full. Nothing is
 * stored in the browser for it, no cookie and no number that would know a visitor
 * again. What is kept and for how long: /privacy and server/visits/README.md.
 *
 * An answer marks itself in the HTML: `data-answer` (its request id) and
 * `data-shelf` around it, `data-nr` on each passage, `data-tell` on a button or
 * link worth knowing about. app/components/visits/01-visit-teller.tsx listens.
 */

/** Set on /privacy: "keep nothing of my visits". */
export const PRIVATE_COOKIE = "asp-private";
/** The owner's sign-in for /review. The browser cannot read it. */
export const REVIEW_COOKIE = "asp-review";

export type ActShelf = "prabhupada" | "dig" | "acharyas";
/** seen: on the screen. reach: the furthest passage on the screen. whole: "show the others". read: unfolded. open: the source. */
export type ActKind = "seen" | "reach" | "whole" | "read" | "open" | "copy";

const ADDRESS = "/api/visit";
const told = new Set<string>();

function send(message: object): void {
  // The owner reading a stored answer is not a visit.
  if (window.location.pathname.startsWith("/review")) return;
  const body = JSON.stringify(message);
  try {
    if (navigator.sendBeacon?.(ADDRESS, body)) return;
    void fetch(ADDRESS, { method: "POST", body, keepalive: true }).catch(() => undefined);
  } catch {
    // Nobody waits for it.
  }
}

/** `from`: the other website somebody came from; only its name is sent. */
export function tellPage(page: string, from: string): void {
  let site: string | null = null;
  try {
    site = from ? new URL(from).hostname.replace(/^www\./, "") : null;
  } catch { /* not an address */ }
  send({ page, from: site && site !== window.location.hostname.replace(/^www\./, "") ? site : null });
}

/** Tells the same thing about the same answer only once. */
export function tellAct(id: string | undefined, shelf: ActShelf, act: ActKind, nr: number | null = null): void {
  const key = `${id}:${shelf}:${act}:${nr}`;
  if (!id || told.has(key)) return;
  told.add(key);
  send({ id, shelf, act, nr });
}

/** What a press inside an answer means, read from the marks in the HTML; null when it means nothing. */
export function readPress(target: Element): { id: string; shelf: ActShelf; act: ActKind; nr: number | null } | null {
  const button = target.closest<HTMLElement>("[data-tell]");
  const answer = button?.closest<HTMLElement>("[data-answer]");
  if (!button || !answer?.dataset.answer) return null;
  // "Read in full" folds the passage up again at the second press.
  if (button.getAttribute("aria-expanded") === "true") return null;
  return {
    id: answer.dataset.answer,
    shelf: answer.dataset.shelf as ActShelf,
    act: button.dataset.tell as ActKind,
    nr: Number(button.closest<HTMLElement>("[data-nr]")?.dataset.nr) || null,
  };
}
