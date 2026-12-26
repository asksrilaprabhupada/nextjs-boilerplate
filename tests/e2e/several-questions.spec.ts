/**
 * A message with several questions, in a real browser: the list, one answer at a
 * time, and the way back. Every search is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import type { SearchResults, SeveralAnswers } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";
import { ADVANCED_RESULT, CLEAN_RESPONSIVE_SEARCH_RESULT, resultEventStream } from "./fixtures/search-results";

const PHONE = { width: 390, height: 844 };
const MESSAGE = "What is the soul? And how many rounds should I chant, and what if I miss them?";
const ADDRESS = `q=${encodeURIComponent(MESSAGE)}`;
const PARTS = [
  { words: "What is the soul?", question: "What is the soul?" },
  { words: "how many rounds should I chant", question: "How many rounds should I chant?" },
  { words: "what if I miss them?", question: "What if I miss my rounds?" },
];
const LATER = ["Can I eat onions?"];

/** The same answer for each question, with its own words in it. */
const his = (question: string): SearchResults => ({
  ...CLEAN_RESPONSIVE_SEARCH_RESULT,
  query: question,
  requestId: `his ${question}`,
  passages: CLEAN_RESPONSIVE_SEARCH_RESULT.passages.map((passage, i) => (i ? passage : { ...passage, text: `Śrīla Prabhupāda: [Fixture: on "${question}"]` })),
});
const theirs = (question: string): AdvancedResults => ({
  ...ADVANCED_RESULT,
  query: question,
  requestId: `theirs ${question}`,
  passages: ADVANCED_RESULT.passages.map((passage, i) => (i ? passage : { ...passage, parts: [], text: `[Fixture: on "${question}"]` })),
});
const each = <T,>(answer: (question: string) => T, failed?: number): SeveralAnswers<T> => ({
  query: MESSAGE,
  several: PARTS.map((part, i) => ({
    ...part, requestId: `${i}`, ...(i === failed ? { answer: null, code: "SEARCH_FAILED" } : { answer: answer(part.question) }),
  })),
  later: LATER,
});

/** Answers every search and remembers what was asked. */
async function answer(page: Page, failed?: number): Promise<URLSearchParams[]> {
  const asked: URLSearchParams[] = [];
  await page.route("**/api/search?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has("warm")) return route.fulfill({ status: 204 });
    asked.push(params);
    const q = params.get("q") ?? "";
    const whole = q === MESSAGE && !params.has("one");
    const [mine, others] = whole ? [each(his, failed), each(theirs, failed)] : [his(q), theirs(q)];
    const first = params.has("shelf") ? others : mine;
    const body = resultEventStream(first as SearchResults).replace("event: done", params.has("both")
      ? `event: acharyas\ndata: ${JSON.stringify(others)}\n\nevent: done` : "event: done");
    return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body });
  });
  return asked;
}

const row = (page: Page, words: string) => page.getByRole("button", { name: words });
const text = (page: Page, question: string) => page.getByText(`[Fixture: on "${question}"]`).first();
const title = (page: Page) => page.getByLabel("Your question").getByRole("heading", { level: 1 });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("a press opens one answer, a second press closes it, and nothing is searched again", async ({ page }) => {
  const asked = await answer(page);
  await page.goto(`/search?${ADDRESS}`);
  await expect(page.getByRole("heading", { name: /holds four questions/ })).toBeVisible();
  await expect(title(page)).toHaveText(MESSAGE);
  await expect(page.getByRole("article")).toHaveCount(0);

  await row(page, PARTS[1].words).click();
  await expect(title(page)).toHaveText(PARTS[1].words);
  await expect(page.getByText("Question 2 of 3")).toBeVisible();
  await expect(text(page, PARTS[1].question)).toBeVisible();
  await expect(text(page, PARTS[0].question)).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // The open question is pressed again: the list is back, and the keyboard stands on its line.
  await title(page).getByRole("button").click();
  await expect(title(page)).toHaveText(MESSAGE);
  await expect(row(page, PARTS[1].words)).toBeFocused();

  await row(page, PARTS[2].words).click();
  await expect(text(page, PARTS[2].question)).toBeVisible();
  // A completed question is only searched; the page prints the visitor's own words.
  await expect(title(page)).toHaveText(PARTS[2].words);
  await page.goBack();
  await expect(row(page, PARTS[2].words)).toBeVisible();

  await row(page, PARTS[0].words).click();
  await page.getByRole("button", { name: "Back to your three questions" }).last().click();
  await expect(row(page, PARTS[0].words)).toBeVisible();
  expect(asked).toHaveLength(1);
});

test("an open question survives a reload, and the previous ācāryas answer the same one", async ({ page }) => {
  const asked = await answer(page);
  await page.goto(`/search?${ADDRESS}`);
  await row(page, PARTS[1].words).click();
  await expect(page).toHaveURL(/part=2/);
  await page.reload();
  await expect(title(page)).toHaveText(PARTS[1].words);
  await expect(text(page, PARTS[1].question)).toBeVisible();
  // The bubble leads to the same question too.
  await expect(page.locator(".asp-bubble")).toHaveAttribute("href", /\/advanced\?.*part=2/);

  const tab = page.getByRole("navigation", { name: "Whose words are shown" });
  await tab.getByRole("link", { name: "Previous ācāryas" }).click();
  await expect(page).toHaveURL(/\/advanced\?.*part=2/);
  await expect(title(page)).toHaveText(PARTS[1].words);
  await expect(text(page, PARTS[1].question)).toBeVisible();

  await title(page).getByRole("button").click();
  await expect(row(page, PARTS[0].words)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await tab.getByRole("link", { name: /Prabhupāda/ }).click();
  await expect(page).toHaveURL(/\/search\?/);
  await expect(row(page, PARTS[0].words)).toBeVisible();
  expect(asked).toHaveLength(1);
});

test("a filter on the ācāryas' page belongs to the open question alone", async ({ page }) => {
  const asked = await answer(page);
  await page.goto(`/advanced?${ADDRESS}&part=1&by=rupa-gosvami`);
  await expect(title(page)).toHaveText(PARTS[0].words);
  await expect(text(page, PARTS[0].question)).toBeVisible();
  const filtered = asked.filter((p) => p.has("by"));
  expect(filtered).toHaveLength(1);
  expect(filtered[0].get("q")).toBe(PARTS[0].question);
  expect(filtered[0].get("one")).toBe("1");
  expect(asked.filter((p) => p.get("q") === MESSAGE)).toHaveLength(1);

  await title(page).getByRole("button").click();
  await expect(row(page, PARTS[1].words)).toBeVisible();
  await expect(page).not.toHaveURL(/by=/);
  await row(page, PARTS[1].words).click();
  await expect(text(page, PARTS[1].question)).toBeVisible();
  expect(asked.filter((p) => p.has("by"))).toHaveLength(1);
});

test("a question whose search failed is asked again by itself", async ({ page }) => {
  const asked = await answer(page, 1);
  await page.goto(`/search?${ADDRESS}`);
  await expect(row(page, PARTS[1].words)).toContainText("The search failed");
  await row(page, PARTS[1].words).click();
  await expect(text(page, PARTS[1].question)).toBeVisible();
  expect(asked.map((p) => p.get("q"))).toEqual([MESSAGE, PARTS[1].question]);
  await title(page).getByRole("button").click();
  await expect(row(page, PARTS[1].words)).toContainText("passages");
});

test("the message can be answered as one question, and a further question asked next", async ({ page }) => {
  const asked = await answer(page);
  await page.goto(`/search?${ADDRESS}`);
  await page.getByRole("link", { name: "Answer it as one question instead" }).click();
  await expect(text(page, MESSAGE)).toBeVisible();
  expect(asked.at(-1)?.get("one")).toBe("1");
  await page.goBack();
  await page.getByRole("link", { name: LATER[0] }).click();
  await expect(text(page, LATER[0])).toBeVisible();
  await expect(title(page)).toHaveText(LATER[0]);
  expect(asked).toHaveLength(3);
});

for (const [name, size] of [["a small phone", { width: 320, height: 568 }], ["a phone", PHONE], ["a tablet", { width: 820, height: 1180 }], ["a computer", { width: 1366, height: 768 }]] as const) {
  test(`list and open question fit on ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await answer(page);
    for (const path of ["search", "advanced"]) {
      await page.goto(`/${path}?${ADDRESS}`);
      await expect(row(page, PARTS[0].words)).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      // The first question stands on the first screen, and every line is large enough for a thumb.
      if (size.height > 600) await expect(row(page, PARTS[0].words)).toBeInViewport({ ratio: 1 });
      for (const { words } of PARTS) expect((await row(page, words).boundingBox())?.height).toBeGreaterThanOrEqual(48);
      await row(page, PARTS[1].words).click();
      await expect(text(page, PARTS[1].question)).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    }
  });
}
