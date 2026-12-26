/**
 * Advanced in a real browser: from an answer to the previous ācāryas' books and
 * back, the filters on a computer and on a phone, and that every screen fits.
 * Every search is a made-up fixture.
 */
import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import type { SearchResults, SearchStep, SearchStepKey } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";
import {
  ADVANCED_RESULT,
  CLEAN_RESPONSIVE_SEARCH_RESULT,
  failureEventStream,
  LONG_ADVANCED_RESULT,
  RESPONSIVE_SEARCH_RESULT,
  RESPONSIVE_TEST_QUERY,
  resultEventStream,
} from "./fixtures/search-results";

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1366, height: 768 };
const QUESTION = `q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`;
const VISVANATHA = "Śrīla Viśvanātha Cakravartī Ṭhākura";

const DONE = "event: done\ndata: {}\n\n";
const STREAM = { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" };

/** One stream for both shelves: his answer first, then what came of the other search. */
const bothStream = (his: SearchResults, theirs: AdvancedResults | "failure") => {
  const [first] = resultEventStream(his).split(DONE);
  return [first, theirs === "failure"
    ? "event: acharyas_failure\ndata: {}\n\n"
    : `event: acharyas\ndata: ${JSON.stringify(theirs)}\n\n`, DONE] as const;
};

interface Answers { his?: SearchResults; theirs?: AdvancedResults | "failure"; alone?: string }

/** Every search is answered from here; the asked addresses are remembered (waking the search up is not one). */
async function answerBoth(page: Page, { his = CLEAN_RESPONSIVE_SEARCH_RESULT, theirs = ADVANCED_RESULT, alone }: Answers = {}): Promise<URLSearchParams[]> {
  const asked: URLSearchParams[] = [];
  await page.route("**/api/search?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has("warm")) return route.fulfill({ status: 204 });
    asked.push(params);
    const body = params.has("both")
      ? bothStream(his, theirs).join("")
      : alone ?? resultEventStream(params.has("shelf") ? ADVANCED_RESULT : CLEAN_RESPONSIVE_SEARCH_RESULT);
    return route.fulfill({ status: 200, headers: STREAM, body });
  });
  return asked;
}

/** "both", "his" or "acharyas" for every search that was made. */
const searches = (asked: URLSearchParams[]) => asked.map((p) => (p.has("both") ? "both" : p.get("shelf") ?? "his"));

/** From now on the page remembers whether the Searching screen was ever to be seen. */
async function watchForSearching(page: Page): Promise<() => Promise<boolean>> {
  await page.addInitScript(() => {
    const look = () => {
      const screen = document.querySelector(".asp-searching");
      if (screen && getComputedStyle(screen).visibility !== "hidden") (window as { sawSearching?: boolean }).sawSearching = true;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  return () => page.evaluate(() => (window as { sawSearching?: boolean }).sawSearching === true);
}

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("one search brings both answers; to and fro and after a reload nothing is searched again", async ({ page }) => {
  const asked = await answerBoth(page);
  await page.goto(`/search?${QUESTION}`);
  const tab = page.getByRole("navigation", { name: "Whose words are shown" });
  await expect(tab.locator("[aria-current=page]")).toContainText("Prabhupāda");

  await tab.getByRole("link", { name: "Previous ācāryas" }).click();
  await expect(page).toHaveURL(/\/advanced\?q=/);
  await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("Translated by HH Bhanu Swami");
  await expect(tab.locator("[aria-current=page]")).toContainText("ācāryas");

  await tab.getByRole("link", { name: /Prabhupāda/ }).click();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole("article").first()).toBeVisible();

  // A phone that put the tab to sleep loads the page anew.
  const sawSearching = await watchForSearching(page);
  await page.reload();
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(await sawSearching()).toBe(false);
  await page.goto(`/advanced?${QUESTION}`);
  await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
  expect(await sawSearching()).toBe(false);
  expect(searches(asked)).toEqual(["both"]);
});

test("a missing step alarms nobody, is explained in one line, and causes no second search", async ({ page }) => {
  const step = (key: SearchStepKey, over: Partial<SearchStep> = {}): SearchStep => ({ step: key, state: "done", ms: 300, count: 100, ...over });
  const missing = {
    degraded: true,
    retrievalStatus: "degraded" as const,
    degradedSources: [{ source: "Search by topic" as const, reason: "too_slow" }],
    report: { totalMs: 2400, steps: [step("meaning"), step("words"), step("topic", { state: "missing", count: null, reason: "too_slow" })] },
  };
  const asked = await answerBoth(page, {
    his: { ...CLEAN_RESPONSIVE_SEARCH_RESULT, ...missing }, theirs: { ...ADVANCED_RESULT, ...missing },
  });
  await page.goto(`/search?${QUESTION}`);
  await expect(page.getByRole("article").first()).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "not available" })).toHaveCount(0);
  const report = page.getByRole("group").filter({ hasText: "How this search went" });
  await expect(report).toContainText("2.4 seconds, 1 step missing");
  await report.getByText("How this search went").click();
  await expect(report).toContainText("missing: it took longer than allowed (too_slow)");
  await expect(report).toContainText("Your own words were searched in full");

  const sawSearching = await watchForSearching(page);
  await page.getByRole("link", { name: "Open Advanced" }).click();
  await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(await sawSearching()).toBe(false);
  expect(searches(asked)).toEqual(["both"]);
});

test("a quick press on Advanced waits on its own page, and the same search goes on", async ({ page }) => {
  const [first, second, end] = bothStream(CLEAN_RESPONSIVE_SEARCH_RESULT, ADVANCED_RESULT);
  let line: ServerResponse | null = null;
  const server = createServer((_request, response) => {
    line = response;
    response.writeHead(200, STREAM);
    response.write(first);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const asked: string[] = [];
    await page.route("**/api/search?**", (route) => {
      const address = route.request().url();
      if (address.includes("warm=")) return route.fulfill({ status: 204 });
      asked.push(address);
      return route.continue({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
    });
    await page.goto(`/search?${QUESTION}`);
    await page.getByRole("link", { name: "Open Advanced" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The passages are coming" })).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    line!.end(second + end);
    await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
    expect(asked).toHaveLength(1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("when only the ācāryas' search failed, the answer stays and Advanced tries once more", async ({ page }) => {
  const asked = await answerBoth(page, { theirs: "failure" });
  await page.goto(`/search?${QUESTION}`);
  await expect(page.getByRole("article").first()).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "not available" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open Advanced" }).click();
  await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
  expect(searches(asked)).toEqual(["both", "acharyas"]);
});

test("Search again brings a new answer while the old one stays", async ({ page }) => {
  const asked = await answerBoth(page, { his: RESPONSIVE_SEARCH_RESULT });
  await page.goto(`/search?${QUESTION}`);
  const warning = page.getByRole("alert").filter({ hasText: "Search by meaning was not available" });
  await warning.getByRole("button", { name: "Search again" }).click();
  await expect(warning).toHaveCount(0);
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(searches(asked)).toEqual(["both", "his"]);
});

test("computer: several ticks make one search, and the address keeps them", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  const asked = await answerBoth(page);
  await page.goto(`/advanced?${QUESTION}`);
  await expect(page.getByRole("article").first()).toBeVisible();
  const bar = page.getByRole("region", { name: "Filters" });
  await expect(bar.getByRole("button", { name: "Filters", exact: true })).toBeHidden();
  const before = asked.length;

  await bar.getByRole("button", { name: "Ācārya" }).click();
  await page.getByRole("searchbox", { name: "Find an ācārya" }).fill("vishwanath");
  await page.getByRole("checkbox").click();
  await expect(page.getByRole("checkbox", { name: VISVANATHA })).toBeChecked();
  await bar.getByRole("button", { name: "Kind" }).click();
  await expect(page.getByRole("checkbox", { name: "Their own books" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Commentaries on a verse" }).click();
  expect(asked).toHaveLength(before);
  await page.getByRole("button", { name: "Show passages" }).click();

  await expect(page).toHaveURL(/by=visvanatha-cakravarti-thakura&kind=commentary$/);
  await expect.poll(() => asked.at(-1)?.getAll("by")).toEqual(["visvanatha-cakravarti-thakura"]);
  expect(asked.at(-1)?.get("shelf")).toBe("acharyas");
  expect(asked).toHaveLength(before + 1);

  await page.reload();
  await expect(bar.getByRole("button", { name: `Ācārya: ${VISVANATHA}` })).toBeVisible();
  await bar.getByRole("button", { name: "Clear all" }).click();
  await expect(page).toHaveURL(new RegExp(`/advanced\\?q=[^&]+$`));
});

test("phone: one Filters button holds all four", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await answerBoth(page);
  await page.goto(`/advanced?${QUESTION}`);
  const bar = page.getByRole("region", { name: "Filters" });
  await expect(bar.getByRole("button")).toHaveCount(1);
  await expect(bar.getByRole("status")).toHaveText("2 passages");
  await bar.getByRole("button", { name: "Filters" }).click();
  const panel = page.getByRole("dialog");
  for (const name of ["Ācārya", "Book", "Scripture", "Kind"]) {
    await expect(panel.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await panel.getByRole("button", { name: "Scripture", exact: true }).click();
  await panel.getByRole("checkbox", { name: "Śrīmad-Bhāgavatam" }).click();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(bar.getByRole("button", { name: "Filters · 1" })).toBeFocused();
  await expect(page).toHaveURL(/scripture=sb$/);
});

for (const [device, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${device}: twenty passages stand on the page, the others in Dig Deeper with filters of their own`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await answerBoth(page, { theirs: LONG_ADVANCED_RESULT });
    await page.goto(`/search?${QUESTION}`);
    await page.getByRole("link", { name: "Open Advanced" }).click();
    await expect(page.getByRole("article")).toHaveCount(20);
    await expect(page.getByRole("button", { name: /^Show \d+ more/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Open Dig Deeper" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("6 more passages retrieved in this search");
    await expect(page).toHaveURL(/\/advanced\?q=[^#]+#dig-deeper$/);
    const rows = page.locator(".asp-rows > li");
    await expect(rows).toHaveCount(6);

    if (device === "phone") await page.getByRole("button", { name: "Filters", exact: true }).click();
    const filters = device === "phone" ? page.getByRole("dialog", { name: "Filters" }) : page.getByRole("navigation", { name: "Filter passages" });
    await filters.getByRole("checkbox", { name: `${VISVANATHA} 3` }).click();
    if (device === "phone") await filters.getByRole("button", { name: "Scripture", exact: true }).click();
    await filters.getByRole("checkbox", { name: /^Śrīmad-Bhāgavatam 3/ }).click();
    await filters.getByRole("checkbox", { name: /^Canto 11/ }).click();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    if (device === "phone") await page.keyboard.press("Escape");
    await expect(rows).toHaveCount(1);
    await expect(page.getByRole("list", { name: "Chosen filters" })).toContainText("Śrīmad-Bhāgavatam · Canto 11");

    // A line opens to the whole passage, here on the page.
    await expect(rows.first()).not.toContainText("Its last words");
    await rows.first().getByRole("button", { name: "Read the whole passage" }).click();
    await expect(rows.first()).toContainText("Its last words");
    await expect(rows.first()).toContainText("Translated by HH Bhanu Swami");

    // The filters stay within reach in a long list.
    await page.getByRole("button", { name: "Clear all" }).last().click();
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(device === "phone" ? page.getByRole("button", { name: /^Filters/ }) : filters).toBeInViewport();

    await page.goBack();
    await expect(page.getByRole("article")).toHaveCount(20);
    await expect(page).toHaveURL(/\/advanced\?q=[^#]+$/);
    // Nothing of this asked the server again.
    expect(searches(asked)).toEqual(["both"]);
  });
}

test("the parts of one commentary open in reading order, with the gap shown", async ({ page }) => {
  await answerBoth(page);
  await page.goto(`/advanced?${QUESTION}`);
  const card = page.getByRole("article").first();
  await card.getByRole("button", { name: /Show all 2 parts/ }).click();
  await expect(card).toContainText(/an earlier part[^…]*…[^…]*the best part/);
  await expect(card.getByRole("link", { name: /Get the book/ })).toHaveAttribute("href", "https://books.example/sarartha");
});

test("a failed search says so, and /advanced without a question goes home", async ({ page }) => {
  await answerBoth(page, { theirs: "failure", alone: failureEventStream });
  await page.goto(`/advanced?${QUESTION}`);
  await expect(page.getByRole("alert").filter({ hasText: "The search failed." })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.goto("/advanced");
  await expect(page).toHaveURL(/\/(\?.*)?$/);
});

test("a press on the faces changes the light, and nothing in the head moves", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await answerBoth(page);
  await page.goto(`/search?${QUESTION}`);
  await expect(page.getByRole("article").first()).toBeVisible();
  const faces = page.getByRole("navigation", { name: "Whose words are shown" });
  // The head rises once, when the answer comes. After that it stands still.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => (a as CSSAnimation).animationName?.startsWith("asp-rise")).map((a) => a.finished)));
  await page.evaluate(() => {
    const places = new Set<string>();
    Object.assign(window, { places });
    const look = () => {
      places.add([".asp-eyebrow", ".asp-answer-q", ".asp-face", ".asp-who-side:last-child .asp-who-name"].map((part) => {
        const box = document.querySelector(part)?.getBoundingClientRect();
        return box ? `${Math.round(box.left)},${Math.round(box.top)}` : "missing";
      }).join(" "));
      requestAnimationFrame(look);
    };
    look();
  });
  await faces.getByRole("link", { name: "Previous ācāryas" }).click();
  await expect(faces.locator("[aria-current=page]")).toHaveText("Previous ācāryas");
  // The browser takes no press while it fades one page into the other.
  await page.waitForFunction(() => document.getAnimations()
    .every((a) => !(a.effect as KeyframeEffect).pseudoElement?.startsWith("::view-transition")));
  await faces.getByRole("link", { name: "Śrīla Prabhupāda" }).click();
  await expect(faces.locator("[aria-current=page]")).toHaveText("Śrīla Prabhupāda");
  await expect(page).toHaveURL(/\/search\?q=/);
  expect(await page.evaluate(() => [...(window as unknown as { places: Set<string> }).places])).toHaveLength(1);
});

for (const [device, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${device}: once the faces are scrolled away, a bubble leads to the other side and back`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await answerBoth(page, { theirs: LONG_ADVANCED_RESULT });
    await page.goto(`/search?${QUESTION}`);
    const bubble = page.locator(".asp-bubble");
    const faces = page.getByRole("navigation", { name: "Whose words are shown" });
    for (const [other, address] of [["Previous ācāryas", /\/advanced\?q=/], ["Śrīla Prabhupāda", /\/search\?q=/]] as const) {
      await expect(page.getByRole("article").first()).toBeVisible();
      // While the faces are there, nothing is there twice.
      await expect(faces).toBeInViewport();
      await expect(bubble).toBeHidden();

      // At the very end it lies on none of the last links.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(bubble).toBeInViewport({ ratio: 1 });
      await expect(bubble).toHaveText(other);
      expect(await page.locator(".asp-foot-link").evaluateAll((links) => links.every((link) => {
        const { left, top, width, height } = link.getBoundingClientRect();
        return link.contains(document.elementFromPoint(left + width - 2, top + height / 2));
      }))).toBe(true);
      expect(await sideways(page)).toBeLessThanOrEqual(0);

      await page.evaluate(() => window.scrollTo(0, 700));
      await expect(bubble).toBeVisible();
      // The head far above is no part of the fade, or it would flash up over the words.
      expect(await page.locator(".asp-dark").first().evaluate((head) => getComputedStyle(head).viewTransitionName)).toBe("none");
      await bubble.click();
      await expect(page).toHaveURL(address);
      await expect(faces.locator("[aria-current=page]")).toHaveText(other);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await page.waitForFunction(() => document.getAnimations()
        .every((a) => !(a.effect as KeyframeEffect).pseudoElement?.startsWith("::view-transition")));
    }
    expect(searches(asked)).toEqual(["both"]);
  });
}

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900]]) {
  test(`${width} px: the faces and the Advanced page fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answerBoth(page);
    for (const path of ["/search", "/advanced"]) {
      await page.goto(`${path}?${QUESTION}`);
      await expect(page.getByRole("article").first()).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      // Both names stand on one line, inside the screen, and never over each other.
      const [his, theirs] = await page.locator(".asp-who-name").evaluateAll((names) => names.map((name) => {
        const { left, right, height } = name.getBoundingClientRect();
        return { left, right, lines: Math.round(height / parseFloat(getComputedStyle(name).lineHeight)) };
      }));
      expect(his.left).toBeGreaterThanOrEqual(0);
      expect(his.right).toBeLessThanOrEqual(theirs.left);
      expect(theirs.right).toBeLessThanOrEqual(width);
      expect([his.lines, theirs.lines]).toEqual([1, 1]);
    }
  });
}
