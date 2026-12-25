/**
 * 41-tell.ts — The page says "somebody opened the website", and nothing else
 *
 * Browser code. One empty message for each arrival, so that the visits of a day
 * can be counted. It says nothing about who came, and nothing is stored in the
 * browser for it. So somebody who comes back an hour later is one more visit; to
 * count people instead, the website would have to know them again.
 */

/** Set on /privacy: "keep nothing of me". */
export const PRIVATE_COOKIE = "asp-private";
/** The owner's sign-in for /review. The browser cannot read it. */
export const REVIEW_COOKIE = "asp-review";

/** What a browser knows about how this page came to be on the screen. */
export interface Arrival {
  /** The page before this one, if the browser tells it. */
  referrer: string;
  /** The name of this website. */
  host: string;
  path: string;
  /** "navigate", "reload" or "back_forward". */
  how: string;
  /** A phone had put the tab to sleep and loads it anew. */
  wokenUp: boolean;
}

/** Whether somebody has just come to the website: not a reload, not Back, not a step from one of its pages to another. */
export function isArrival({ referrer, host, path, how, wokenUp }: Arrival): boolean {
  if (how !== "navigate" || wokenUp || path.startsWith("/review")) return false;
  try {
    return !referrer || new URL(referrer).host !== host;
  } catch {
    return true;
  }
}

let told = false;

/** Called once the page is there. Nobody waits for it. */
export function tellVisit(): void {
  if (told) return;
  told = true;
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  const arrival: Arrival = {
    referrer: document.referrer,
    host: window.location.host,
    path: window.location.pathname,
    how: entry?.type ?? "navigate",
    wokenUp: (document as { wasDiscarded?: boolean }).wasDiscarded === true,
  };
  if (!isArrival(arrival)) return;
  void fetch("/api/visit", { method: "POST", keepalive: true }).catch(() => undefined);
}
