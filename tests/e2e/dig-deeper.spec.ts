/**
 * Dig Deeper in a real browser: one window for both sides over the answer, its
 * filters at the top, every passage as the same card as on the page, and the way
 * back to the same place. Every search is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import type { SearchResults } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";
import {
  CLEAN_RESPONSIVE_SEARCH_RESULT as HIS, failureEventStream, LONG_ADVANCED_RESULT, RESPONSIVE_TEST_QUERY, resultEventStream,
} from "./fixtures/search-results";

const QUESTION = `q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`;
const VISVANATHA = "Śrīla Viśvanātha Cakravartī Ṭhākura";
const SIZES = [["phone", { width: 390, height: 844 }], ["computer", { width: 1366, height: 600 }]] as const;
/** The best match of the ācāryas stands between his first and his second. */
const THEIRS: AdvancedResults = { ...LONG_ADVANCED_RESULT, passages: LONG_ADVANCED_RESULT.passages.map((p, i) => ({ ...p, score: 0.95 - i / 100 })) };

interface Answers { his?: SearchResults; theirs?: AdvancedResults | "failure"; alone?: string }

/** One stream for both sides, as the server sends it; returns what was asked: "both", "his" or "acharyas". */
async function answer(page: Page, { his = HIS, theirs = THEIRS, alone = resultEventStream(THEIRS) }: Answers = {}): Promise<string[]> {
  const asked: string[] = [];
  await page.route("**/api/search?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has("warm")) return route.fulfill({ status: 204 });
    asked.push(params.has("both") ? "both" : params.get("shelf") ?? "his");
    const second = theirs === "failure" ? "event: acharyas_failure\ndata: {}\n\n" : `event: acharyas\ndata: ${JSON.stringify(theirs)}\n\n`;
    return route.fulfill({
      status: 200, headers: { "content-type": "text/event-stream" },
      body: params.has("both") ? resultEventStream(his).replace("event: done", `${second}event: done`) : alone,
    });
  });
  return asked;
}

const dig = (page: Page) => page.getByRole("dialog", { name: /^Dig deeper/ });
const cards = (page: Page) => dig(page).getByRole("article");
const count = (page: Page) => dig(page).locator(".asp-dw-count");
const side = (page: Page, name: string) => dig(page).getByRole("group", { name: "Whose words are shown" }).getByRole("button", { name });
const filter = (page: Page, name: string) => dig(page).getByRole("group", { name: "Filters" }).getByRole("button", { name });
const tick = (page: Page, name: string | RegExp) => dig(page).getByRole("checkbox", { name });

async function openOn(page: Page, path: "/search" | "/advanced") {
  await page.goto(`${path}?${QUESTION}`);
  await page.getByRole("button", { name: "Open Dig Deeper" }).click();
  await expect(dig(page)).toBeVisible();
}

for (const [device, size] of SIZES) {
  test(`${device}: everything in one window, each passage as the same card, and back to the same place`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await answer(page);
    await page.goto(`/search?${QUESTION}`);
    const card = page.getByRole("region", { name: "35 passages found in this search" });
    await expect(card).toContainText("9 of Śrīla Prabhupāda and 26 of the previous ācāryas");
    await card.scrollIntoViewIfNeeded();
    const place = await page.evaluate(() => window.scrollY);
    expect(place).toBeGreaterThan(200);
    const onThePage = await page.getByRole("article", { name: "Passage 2" }).locator(".asp-ptext").innerText();

    // It opens on the side the visitor came from, with the best passages too.
    await card.getByRole("button", { name: "Open Dig Deeper" }).click();
    await expect(side(page, "Śrīla Prabhupāda")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(9);
    await expect(cards(page).nth(1).locator(".asp-ptext")).toHaveText(onThePage);
    await expect(page).toHaveURL(/#dig-deeper$/);

    // Both sides in one list, by how well they fit, each with the name of the one who speaks.
    await side(page, "Everything").click();
    await expect(count(page)).toHaveText("35 passages");
    await expect(cards(page)).toHaveCount(35);
    await expect(cards(page).locator("h3").first()).toHaveText("Śrīla Prabhupāda");
    await expect(cards(page).locator("h3").nth(1)).toHaveText(VISVANATHA);
    await expect(cards(page).first()).toContainText("with Devotee");
    await expect(cards(page).nth(1)).toContainText("Translated by HH Bhanu Swami");
    // The bar stays while the passages scroll, and nothing is cut off at the side.
    await dig(page).getByRole("region", { name: "The passages" }).evaluate((list) => list.scrollTo(0, list.scrollHeight));
    await expect(filter(page, "Scripture")).toBeInViewport({ ratio: 1 });
    await expect(dig(page).getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
    expect(await dig(page).evaluate((box) => Math.max(...[box, box.querySelector(".asp-dw-list")!, box.querySelector(".asp-dw-bar")!]
      .map((e) => e.scrollWidth - e.clientWidth)))).toBeLessThanOrEqual(0);

    await dig(page).getByRole("button", { name: "Close" }).click();
    await expect(dig(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/search\?q=[^#]+$/);
    expect(await page.evaluate(() => window.scrollY)).toBe(place);

    // The phone's own Back closes it too, and a reload shows it again.
    await card.getByRole("button", { name: "Letters" }).click();
    await expect(cards(page)).toHaveCount(2);
    await page.goBack();
    await expect(dig(page)).toHaveCount(0);
    await page.goForward();
    await expect(dig(page)).toBeVisible();
    await page.reload();
    await expect(cards(page)).toHaveCount(9);
    await page.keyboard.press("Escape");
    await expect(dig(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/search\?q=[^#]+$/);
    // Nothing of this asked the server again.
    expect(asked).toEqual(["both"]);
  });

  test(`${device}: the filters go from kind to book to chapter and back`, async ({ page }) => {
    await page.setViewportSize(size);
    await answer(page);
    await openOn(page, "/search");

    await filter(page, "Kind").click();
    await tick(page, /^Books 4/).click();
    await expect(dig(page).getByRole("button", { name: "Show 4 passages" })).toBeInViewport({ ratio: 1 });
    // Another button opens its own panel; the one before closes.
    await filter(page, "Book").click();
    await expect(tick(page, /^Books/)).toHaveCount(0);
    await tick(page, /^Śrīmad-Bhāgavatam 1/).click();
    await filter(page, "Year").click();
    await expect(tick(page, "1975 0")).toBeDisabled();
    // Escape closes the panel, and only then the window.
    await page.keyboard.press("Escape");
    await expect(dig(page).getByRole("button", { name: /^Show \d/ })).toHaveCount(0);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("7.8.9");
    await expect(count(page)).toHaveText("1 of 9 passages");

    // What is chosen stands above the passages, and goes with one press.
    const chosen = dig(page).getByRole("list", { name: "Chosen filters" });
    await chosen.getByRole("button", { name: "Take away: Śrīmad-Bhāgavatam" }).click();
    await expect(cards(page)).toHaveCount(4);
    // Each side keeps its own choice.
    await side(page, "Everything").click();
    await expect(count(page)).toHaveText("35 passages");
    await filter(page, "Scripture").click();
    await tick(page, /^Śrīmad-Bhāgavatam 14/).click();
    await tick(page, "Canto 11 1").click();
    await dig(page).getByRole("button", { name: "Show 1 passage" }).click();
    await expect(chosen).toContainText("Śrīmad-Bhāgavatam · Canto 11");
    await side(page, "Śrīla Prabhupāda").click();
    await expect(count(page)).toHaveText("4 of 9 passages");
    await chosen.getByRole("button", { name: "Clear all" }).click();
    await expect(cards(page)).toHaveCount(9);

    // In the order of the books, his stand before theirs.
    await side(page, "Everything").click();
    await chosen.getByRole("button", { name: "Clear all" }).click();
    await dig(page).getByRole("button", { name: "Book order" }).click();
    await expect(dig(page).locator(".asp-dw-group")).toHaveText(["Śrīla Prabhupāda 9 passages", "Previous ācāryas 26 passages"]);
    await expect(cards(page).first()).toContainText("Bhagavad-gītā 6.34");
  });

  test(`${device}: over the ācāryas' page it opens on their side, and a long passage opens in place`, async ({ page }) => {
    await page.setViewportSize(size);
    const theirs = { ...THEIRS, passages: THEIRS.passages.map((p, i) => (i === 0 ? { ...p, text: `${"One more sentence of it stands here. ".repeat(90)}Its last words.` } : p)) };
    const asked = await answer(page, { theirs });
    await page.goto(`/search?${QUESTION}`);
    await page.getByRole("link", { name: "Open Advanced" }).click();
    await expect(page.getByRole("article")).toHaveCount(20);
    await page.getByRole("button", { name: "Open Dig Deeper" }).click();
    await expect(side(page, "Previous ācāryas")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(26);

    const first = cards(page).first();
    await first.getByRole("button", { name: "Read in full" }).click();
    await expect(first.getByRole("button", { name: "Show less" })).toBeVisible();
    await expect(first).toContainText("Its last words.");

    await filter(page, "Ācārya").click();
    await tick(page, `${VISVANATHA} 13`).click();
    await dig(page).getByRole("button", { name: "Show 13 passages" }).click();
    await expect(cards(page)).toHaveCount(13);
    await side(page, "Śrīla Prabhupāda").click();
    await expect(cards(page)).toHaveCount(9);
    expect(asked).toEqual(["both"]);
  });
}

test("the window behind “Why this matters” closes alone", async ({ page }) => {
  await answer(page);
  await openOn(page, "/search");
  await expect(cards(page)).toHaveCount(9);
  await dig(page).getByRole("button", { name: "Why this matters" }).click();
  const why = page.getByRole("dialog", { name: "Before you follow a passage" });
  await expect(why).toBeVisible();
  const list = dig(page).getByRole("region", { name: "The passages" });
  const place = await list.evaluate((e) => e.scrollTop);
  expect(place).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(why).toHaveCount(0);
  await expect(dig(page)).toBeVisible();
  expect(await list.evaluate((e) => e.scrollTop)).toBe(place);

  // A press beside the window closes it; words that are marked across its edge do not.
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.mouse.move(700, 500);
  await page.mouse.down();
  await page.mouse.move(8, 500);
  await page.mouse.up();
  await expect(dig(page)).toBeVisible();
  await page.mouse.click(8, 500);
  await expect(dig(page)).toHaveCount(0);
});

test("a side whose search failed is asked for only when somebody wants to see it", async ({ page }) => {
  const asked = await answer(page, { theirs: "failure" });
  await openOn(page, "/search");
  await expect(cards(page)).toHaveCount(9);
  expect(asked).toEqual(["both"]);
  await side(page, "Everything").click();
  await expect(cards(page)).toHaveCount(35);
  expect(asked).toEqual(["both", "acharyas"]);
});

test("a side that fails again says so, and his passages stay", async ({ page }) => {
  const asked = await answer(page, { theirs: "failure", alone: failureEventStream });
  await openOn(page, "/search");
  await side(page, "Everything").click();
  await expect(dig(page).getByRole("alert")).toContainText("The previous ācāryas' passages could not be searched this time.");
  await expect(cards(page)).toHaveCount(9);
  await dig(page).getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => asked).toEqual(["both", "acharyas", "acharyas"]);
});

test("without scores on one side the two lists stay apart, his first", async ({ page }) => {
  await answer(page, { theirs: { ...THEIRS, rankingUnavailable: true } });
  await openOn(page, "/advanced");
  await side(page, "Everything").click();
  await expect(dig(page).locator(".asp-dw-group")).toHaveText(["Śrīla Prabhupāda 9 passages", "Previous ācāryas 26 passages"]);
});

for (const [width, height] of [[320, 568], [360, 640], [768, 1024], [844, 390], [1024, 768], [1920, 1080], [2560, 1440]]) {
  test(`${width} x ${height}: the window, its filters and a passage fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answer(page);
    for (const path of ["/search", "/advanced"] as const) {
      await openOn(page, path);
      for (const name of ["Everything", "Śrīla Prabhupāda", "Previous ācāryas"]) {
        await side(page, name).click();
        for (const button of await dig(page).locator(".asp-dw-bar button, .asp-pop-close").all()) await expect(button).toBeInViewport({ ratio: 1 });
        await filter(page, "Kind").click();
        await expect(dig(page).getByRole("button", { name: /^Show \d/ })).toBeInViewport({ ratio: 1 });
        await filter(page, "Kind").click();
        await expect(cards(page).first()).toBeInViewport();
        expect(await dig(page).evaluate((box) => Math.max(...[box, ...box.querySelectorAll(".asp-dw-list, .asp-dw-bar, .asp-dw-sides, .asp-dw-filters")]
          .map((e) => e.scrollWidth - e.clientWidth)))).toBeLessThanOrEqual(0);
      }
      await page.keyboard.press("Escape");
      await expect(dig(page)).toHaveCount(0);
    }
  });
}
