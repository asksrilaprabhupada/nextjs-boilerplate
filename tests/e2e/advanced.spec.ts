/**
 * Advanced in a real browser: from an answer to the previous ācāryas' books and
 * back, the filters on a computer and on a phone, and that every screen fits.
 * Every search is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  ADVANCED_RESULT,
  CLEAN_RESPONSIVE_SEARCH_RESULT,
  failureEventStream,
  RESPONSIVE_TEST_QUERY,
  resultEventStream,
} from "./fixtures/search-results";

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1366, height: 768 };
const QUESTION = `q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`;
const VISVANATHA = "Śrīla Viśvanātha Cakravartī Ṭhākura";

/** Each shelf gets its own answer; the asked addresses are remembered. */
async function answerBoth(page: Page, advanced = resultEventStream(ADVANCED_RESULT)): Promise<URLSearchParams[]> {
  const asked: URLSearchParams[] = [];
  await page.route("**/api/search?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    asked.push(params);
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      headers: { "cache-control": "no-cache, no-transform", connection: "close" },
      body: params.get("shelf") === "acharyas" ? advanced : resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT),
    });
  });
  return asked;
}

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the tab leads from the answer to Advanced and back, and nothing is searched twice", async ({ page }) => {
  const asked = await answerBoth(page);
  await page.goto(`/search?${QUESTION}`);
  const tab = page.getByRole("navigation", { name: "Whose books are shown" });
  await expect(tab.locator("[aria-current=page]")).toContainText("Prabhupāda");
  expect(asked.every((p) => !p.has("shelf"))).toBe(true);

  await tab.getByRole("link", { name: /Advanced/ }).click();
  await expect(page).toHaveURL(/\/advanced\?q=/);
  await expect(page.getByRole("heading", { name: VISVANATHA })).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("Translated by HH Bhanu Swami");
  await expect(tab.locator("[aria-current=page]")).toContainText("ācāryas");
  const before = asked.length;

  await tab.getByRole("link", { name: /Prabhupāda/ }).click();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(asked).toHaveLength(before);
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

test("the parts of one commentary open in reading order, with the gap shown", async ({ page }) => {
  await answerBoth(page);
  await page.goto(`/advanced?${QUESTION}`);
  const card = page.getByRole("article").first();
  await card.getByRole("button", { name: /Show all 2 parts/ }).click();
  await expect(card).toContainText(/an earlier part[^…]*…[^…]*the best part/);
  await expect(card.getByRole("link", { name: /Get the book/ })).toHaveAttribute("href", "https://books.example/sarartha");
});

test("a failed search says so, and /advanced without a question goes home", async ({ page }) => {
  await answerBoth(page, failureEventStream);
  await page.goto(`/advanced?${QUESTION}`);
  await expect(page.getByRole("alert").filter({ hasText: "The search failed." })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.goto("/advanced");
  await expect(page).toHaveURL(/\/(\?.*)?$/);
});

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900]]) {
  test(`${width} px: the tab and the Advanced page fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answerBoth(page);
    for (const path of ["/search", "/advanced"]) {
      await page.goto(`${path}?${QUESTION}`);
      await expect(page.getByRole("article").first()).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      // No word of the tab is cut off at the edge of its half.
      expect(await page.evaluate(() => [...document.querySelectorAll(".asp-tab")].every((half) => {
        const edge = half.getBoundingClientRect();
        return [...half.querySelectorAll(".asp-tab-name, .asp-tab-btn, .asp-tab-kicker")].every((el) => {
          const box = el.getBoundingClientRect();
          return box.left >= edge.left && box.right <= edge.right && box.top >= edge.top && box.bottom <= edge.bottom;
        });
      }))).toBe(true);
    }
  });
}
