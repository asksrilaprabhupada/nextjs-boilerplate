/**
 * The website in a real browser, on phone, tablet and computer sizes.
 *
 * Every /api/search request is answered by a fixed fixture, so these checks
 * never reach the library or a paid provider. They prove what a reader needs:
 * Enter starts the search, each screen fits its width, a partial answer says
 * so, Dig Deeper sorts by kind, book and more, and a failed search is
 * honest about it.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  CLEAN_RESPONSIVE_SEARCH_RESULT,
  failureEventStream,
  RESPONSIVE_SEARCH_RESULT,
  RESPONSIVE_TEST_QUERY,
  resultEventStream,
} from "./fixtures/search-results";

const VIEWPORTS = [
  { name: "phone-320", width: 320, height: 568 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "landscape-844", width: 844, height: 390 },
  { name: "computer-1440", width: 1440, height: 900 },
] as const;
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1366, height: 768 };

const searchPath = `/search?q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`;

/** Answers every search with this stream, and remembers the questions asked. */
async function answerWith(page: Page, body: string, until?: Promise<void>): Promise<string[]> {
  const asked: string[] = [];
  await page.route("**/api/search?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    // Waking the search up asks nothing; the passages for Advanced are tested in advanced.spec.ts.
    if (params.has("warm")) return route.fulfill({ status: 204 });
    if (params.has("shelf")) return route.fulfill({ status: 503, json: {} });
    asked.push(params.get("q") ?? "");
    await until;
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      headers: { "cache-control": "no-cache, no-transform", connection: "close" },
      body,
    });
  });
  return asked;
}

async function expectFitsWidth(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => (
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  )), { message: "the page must not scroll sideways" }).toBeLessThanOrEqual(0);
}

for (const [device, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${device}: Enter in the question box starts the search`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await answerWith(page, resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT));
    await page.goto("/?entrance=0");

    const box = page.getByRole("searchbox", { name: "Your question" });
    await box.fill("What is the soul?");
    await box.press("Enter");

    await expect(page).toHaveURL(/\/search\?q=What%20is%20the%20soul%3F$/);
    await expect(page.getByRole("article", { name: "Passage 1", exact: true })).toBeVisible();
    expect(asked[0]).toBe("What is the soul?");
  });
}

test("Enter in the box at the top of an answer asks the next question", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  const asked = await answerWith(page, resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT));
  await page.goto(searchPath);

  const box = page.getByRole("searchbox", { name: "Ask another question" });
  await box.fill("BG 2.13");
  await box.press("Enter");

  await expect(page).toHaveURL(/\/search\?q=BG%202\.13$/);
  await expect.poll(() => asked.at(-1)).toBe("BG 2.13");
});

test("the Ask button searches, and an empty box does not", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const asked = await answerWith(page, resultEventStream());
  await page.goto("/?entrance=0");

  const box = page.getByRole("searchbox", { name: "Your question" });
  await box.press("Enter");
  await expect(page).toHaveURL(/\/\?entrance=0$/);
  expect(asked).toHaveLength(0);

  await box.fill("control of the mind");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=control%20of%20the%20mind$/);
});

for (const [device, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${device}: an example question goes into the box and waits for Enter`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await answerWith(page, resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT));
    await page.goto("/?entrance=0");

    const open = page.getByRole("button", { name: "Example questions" });
    await open.click();
    const questions = page.getByRole("dialog", { name: "Example questions" });
    await expect(questions.getByRole("listitem")).toHaveCount(10);
    await page.keyboard.press("Escape");
    await expect(questions).toBeHidden();
    await expect(open).toBeFocused();

    await open.click();
    const third = questions.getByRole("listitem").nth(2).getByRole("button");
    const text = (await third.locator("span").last().innerText()).trim();
    await third.click();
    const box = page.getByRole("searchbox", { name: "Your question" });
    await expect(box).toHaveValue(text);
    expect(asked).toHaveLength(0);
    await box.press("Enter");
    await expect.poll(() => asked[0]).toBe(text);
  });
}

test("the website opens light, and dark only after the moon button", async ({ page }) => {
  await page.setViewportSize(COMPUTER);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?entrance=0");
  const ground = () => page.locator(".asp-dark").first().evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await ground()).toBe("rgb(251, 248, 241)");
  await page.getByRole("button", { name: /Warm Evening/ }).click();
  await expect.poll(ground).toBe("rgb(22, 18, 12)");
  await page.reload();
  expect(await ground()).toBe("rgb(22, 18, 12)");
});

for (const viewport of VIEWPORTS) {
  test(`${viewport.name}: home, answer and Dig Deeper fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await answerWith(page, resultEventStream());

    await page.goto("/?entrance=0");
    await expect(page.getByRole("searchbox", { name: "Your question" })).toBeVisible();
    await expectFitsWidth(page);

    await page.goto(searchPath);
    await expect(page.getByRole("article")).toHaveCount(RESPONSIVE_SEARCH_RESULT.passages.length);
    await expectFitsWidth(page);

    await page.getByRole("button", { name: "Open Dig Deeper" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("6 more passages");
    await expectFitsWidth(page);
  });
}

test("a partial answer says so before the first passage, a whole one does not", async ({ page }) => {
  await answerWith(page, resultEventStream());
  await page.goto(searchPath);
  const warning = page.getByRole("alert").filter({ hasText: "Search by meaning was not available" });
  await expect(warning).toBeVisible();
  expect(await warning.evaluate((element) => {
    const first = document.querySelector("article");
    return Boolean(first && (element.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING));
  })).toBe(true);

  await page.unrouteAll({ behavior: "wait" });
  await answerWith(page, resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT));
  await page.goto("/search?q=another%20question");
  await expect(page.getByRole("article").first()).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "not available" })).toHaveCount(0);
});

test("a passage links to its page and names who wrote or spoke it", async ({ page }) => {
  await answerWith(page, resultEventStream());
  await page.goto(searchPath);
  const verse = page.locator('article[data-passage-type="verse"]').first();
  await expect(verse).toContainText("Bhagavad-gītā 6.34 · Translation");
  await expect(verse.getByRole("link", { name: "Read Bg. 6.34 in full on Vedabase (opens in a new tab)" }))
    .toHaveAttribute("href", "https://vedabase.io/en/library/bg/6/34/");
  await expect(page.locator('article[data-passage-type="lecture"]').first())
    .toContainText("Speaker not identified");
});

for (const [device, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${device}: Dig Deeper goes from kind to book to chapter and back`, async ({ page }) => {
    await page.setViewportSize(size);
    await answerWith(page, resultEventStream());
    await page.goto(searchPath);
    await page.getByRole("button", { name: "Open Dig Deeper" }).click();

    // Beside the passages on a computer, in a window on a phone.
    const phone = device === "phone";
    const rows = page.locator(".asp-rows > li");
    const button = page.getByRole("button", { name: /^Filters/ });
    const filters = phone ? page.getByRole("dialog", { name: "Filters" }) : page.getByRole("navigation", { name: "Filter passages" });
    await expect(rows).toHaveCount(6);
    if (phone) await button.click(); else await expect(button).toBeHidden();
    const tick = (name: string | RegExp) => filters.getByRole("checkbox", { name });
    const open = (name: string) => filters.getByRole("button", { name, exact: true }).click();

    await tick(/^Books 3/).click();
    if (phone) await open("Book");
    await tick(/^Śrīmad-Bhāgavatam 1/).click();
    await expect(tick(/^Letters 0/)).toBeDisabled();
    await open("Year");
    await expect(tick("1975 0")).toBeDisabled();
    await expectFitsWidth(page);
    if (phone) await filters.getByRole("button", { name: "Show 1 passage" }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("7.8.9");

    // What is chosen stands above the passages, and goes with one press.
    const chosen = page.getByRole("list", { name: "Chosen filters" });
    await chosen.getByRole("button", { name: "Take away: Śrīmad-Bhāgavatam" }).click();
    await expect(rows).toHaveCount(3);
    await expect(page.getByRole("status").filter({ hasText: "3 of 6 retrieved in this search. 1 more that fits stands on the page before." })).toBeVisible();
    await chosen.getByRole("button", { name: "Clear all" }).click();
    await expect(rows).toHaveCount(6);
    await page.getByRole("button", { name: "Book order" }).click();
    await expect(rows.first()).toContainText("7.8.9");

    await page.getByRole("button", { name: "Back to the answer" }).click();
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(page).toHaveURL(/\/search\?q=[^#]+$/);

    // The card leads straight to one kind.
    await page.getByRole("region", { name: /more passages/ }).getByRole("button", { name: "Letters" }).click();
    await expect(rows).toHaveCount(1);
    await page.goBack();
    await expect(page.getByRole("article").first()).toBeVisible();
  });
}

/** Nine passages: talk, verse, letter, three times over. */
const LONG_ANSWER = {
  ...CLEAN_RESPONSIVE_SEARCH_RESULT,
  passages: [0, 1, 2].flatMap(() => CLEAN_RESPONSIVE_SEARCH_RESULT.passages.slice(0, 3)),
};

for (const [device, size, opening] of [["phone", PHONE, 5], ["computer", COMPUTER, 7]] as const) {
  test(`${device}: the best passages first, then all of them, or one kind`, async ({ page }) => {
    await page.setViewportSize(size);
    await answerWith(page, resultEventStream(LONG_ANSWER));
    await page.goto(searchPath);
    const passages = page.getByRole("article");
    const pick = page.getByRole("group", { name: "Show passages from" });
    await expect(passages).toHaveCount(opening);

    // One kind shows all of its passages, each with its own place in the answer.
    await pick.getByRole("button", { name: "Letters 3" }).click();
    await expect(passages).toHaveCount(3);
    await expect(passages.last()).toHaveAccessibleName("Passage 9");
    await expect(page.getByRole("button", { name: /^Show the other/ })).toHaveCount(0);

    await pick.getByRole("button", { name: "All 9" }).click();
    await expect(passages).toHaveCount(opening);
    await page.getByRole("button", { name: `Show the other ${9 - opening} passages` }).click();
    await expect(passages).toHaveCount(9);
    await expect(passages.nth(opening)).toBeFocused();

    // Dig Deeper and back leaves the page as it was.
    await page.getByRole("button", { name: "Open Dig Deeper" }).click();
    await page.getByRole("button", { name: "Back to the answer" }).click();
    await expect(passages).toHaveCount(9);
    await expect(page.getByRole("link", { name: "Open Advanced" })).toHaveAttribute("href", /^\/advanced\?q=/);
    await expectFitsWidth(page);
  });
}

test("the waiting screen shows real progress, and a failed search says so", async ({ page }) => {
  await page.setViewportSize(PHONE);
  let release!: () => void;
  const until = new Promise<void>((resolve) => { release = resolve; });
  await answerWith(page, resultEventStream(), until);
  try {
    await page.goto(searchPath);
    await expect(page.getByRole("progressbar", { name: "Search progress" })).toBeVisible();
    await expectFitsWidth(page);
  } finally {
    release();
  }
  await expect(page.getByRole("article").first()).toBeVisible();

  await page.unrouteAll({ behavior: "wait" });
  await answerWith(page, failureEventStream);
  await page.goto("/search?q=another%20question");
  const error = page.getByRole("alert").filter({ hasText: "The search failed." });
  await expect(error).toBeVisible();
  await expect(error.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(error.getByRole("link", { name: "New search" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("reduced motion keeps every screen readable and still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await answerWith(page, resultEventStream());
  await page.goto(searchPath);
  const first = page.getByRole("article").first();
  await expect(first).toBeVisible();
  expect(await first.evaluate((element) => getComputedStyle(element).opacity)).toBe("1");
  expect(await page.evaluate(() => document.getAnimations()
    .filter((animation) => animation.playState === "running"
      && animation.effect?.getComputedTiming().iterations === Infinity).length)).toBe(0);
});
