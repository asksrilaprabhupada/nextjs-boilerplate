/**
 * The visit book in a real browser: that a visit is counted once and nothing else
 * is told, that somebody can say no, and the owner's review page on a phone and on
 * a computer. Every search and every stored question is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import type { KeptAnswer, OneQuestion, Overview, QuestionList, Totals } from "@/app/lib/43-review";
import { ADVANCED_RESULT, CLEAN_RESPONSIVE_SEARCH_RESULT, RESPONSIVE_TEST_QUERY, resultEventStream } from "./fixtures/search-results";

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1366, height: 768 };
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ── what the pages tell ──────────────────────────────────────────────────── */

/** Every message to the visit book, with what it says. */
async function listen(page: Page): Promise<(string | null)[]> {
  const told: (string | null)[] = [];
  await page.route("**/api/visit", (route) => {
    told.push(route.request().postData());
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/search?**", (route) => new URL(route.request().url()).searchParams.has("warm")
    ? route.fulfill({ status: 204 })
    : route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT) }));
  return told;
}

test("a visit is counted once, whatever is asked, opened or loaded anew, and nothing else is told", async ({ page }) => {
  const told = await listen(page);
  await page.goto("/?entrance=0");
  await expect.poll(() => told).toHaveLength(1);
  await page.getByRole("searchbox", { name: "Your question" }).fill(RESPONSIVE_TEST_QUERY);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.getByRole("article").first().getByRole("button", { name: /Copy/ }).click();
  await page.getByRole("button", { name: "Open Dig Deeper" }).click();
  const window = page.getByRole("dialog", { name: /^Dig deeper/ });
  await expect(window).toBeVisible();
  await page.reload();
  await expect(window).toBeVisible();
  // The one message is empty, and no cookie was set.
  expect(told).toEqual([null]);
  expect(await page.context().cookies()).toEqual([]);
});

test("the note under the question box leads to a page where somebody can say no", async ({ page }) => {
  await listen(page);
  await page.setViewportSize(PHONE);
  await page.goto("/?entrance=0");
  await page.getByText("to develop this website further").getByRole("link", { name: "Read more" }).click();
  await expect(page.getByRole("heading", { name: "What we save" })).toBeVisible();
  expect(await sideways(page)).toBe(0);

  await page.getByRole("button", { name: "Do not save my questions" }).click();
  const chosen = page.getByRole("button", { name: "Your questions are not saved" });
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
  expect(await page.context().cookies()).toMatchObject([{ name: "asp-private", value: "1" }]);
  await page.reload();
  await chosen.click();
  await expect(page.getByRole("button", { name: "Do not save my questions" })).toBeVisible();
  expect(await page.context().cookies()).toEqual([]);
});

/* ── the review page ──────────────────────────────────────────────────────── */

const TOTALS: Totals = {
  visits: 12, questions: 31, filtered: 4, trouble: 3, failed: 1, missing: 1, nothing: 1,
  median_ms: 2900, reviewed: 5, good: 3, partly: 1, wrong: 1,
};
const OVERVIEW: Overview = {
  totals: TOTALS, before: { ...TOTALS, visits: 9, questions: 20 }, first: "2026-12-20",
  days: [{ day: "2026-12-24", visits: 5, questions: 11 }, { day: "2026-12-25", visits: 7, questions: 20 }],
  asked: [{ words: "What is the soul?", times: 3, id: "question-1" }], topics: [{ name: "The soul", times: 5 }], books: [{ name: "Made-up Book", times: 12 }],
};
const ANSWER: KeptAnswer = { state: "ok", code: null, ms: 2900, passages: 2, more: 2, mark: null, note: null, unfit: null };
const question = (nr: number, words: string): OneQuestion => ({
  id: `question-${nr}`, at: `2026-12-25T1${nr}:05:00Z`, words, corrected: null, topics: [{ name: "The soul", side: "understanding" }], filters: null,
  answers: { prabhupada: ANSWER, acharyas: ANSWER }, exact: { prabhupada: CLEAN_RESPONSIVE_SEARCH_RESULT, acharyas: ADVANCED_RESULT },
});
const QUESTIONS = [question(2, "What is the soul?"), question(1, "Why do we suffer?")];
const PASSWORD = "four plain words 12";

/** A made-up visit book behind the page's one address; returns what was asked of it. */
async function visitBook(page: Page): Promise<Record<string, unknown>[]> {
  const asked: Record<string, unknown>[] = [];
  let signedIn = false;
  // On a developer's own computer Next.js puts its round button over the bar at the bottom.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    document.head.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal { display: none }" }));
  }));
  await page.route("**/api/visit", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/review", (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown> & { ask: string };
    asked.push(body);
    if (body.ask === "sign-in") {
      signedIn = body.password === PASSWORD;
      return route.fulfill(signedIn ? { json: { ok: true } } : { status: 403, json: { code: "password" } });
    }
    if (!signedIn) return route.fulfill({ status: 401, json: { code: "signed_out" } });
    const list: QuestionList = { rows: QUESTIONS, more: false };
    const replies: Record<string, unknown> = { overview: OVERVIEW, questions: list, one: QUESTIONS.find((q) => q.id === body.id) ?? null };
    return route.fulfill({ json: replies[body.ask] ?? { ok: true } });
  });
  return asked;
}

async function signIn(page: Page, address = "/review") {
  await page.goto(address);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Open", exact: true }).click();
}

test("the review page shows nothing before the right password", async ({ page }) => {
  await visitBook(page);
  await page.goto("/review");
  await page.getByLabel("Password").fill("something else");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not the password" })).toBeVisible();
  await expect(page.getByText("Reviewed by you")).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

for (const [name, size] of [["phone", PHONE], ["computer", COMPUTER]] as const) {
  test(`${name}: the numbers, the list, and one answer that is judged`, async ({ page }) => {
    await page.setViewportSize(size);
    const asked = await visitBook(page);
    await signIn(page);
    await expect(page.getByText("11 more than the 30 days before")).toBeVisible();
    await page.getByText("More numbers").click();
    expect(await sideways(page)).toBe(0);

    await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Questions" }).click();
    await expect(page).toHaveURL(/view=questions/);
    expect(await sideways(page)).toBe(0);
    await page.getByRole("button", { name: /What is the soul\?/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "What is the soul?" })).toBeVisible();
    const first = CLEAN_RESPONSIVE_SEARCH_RESULT.passages[0];
    await expect(page.getByRole("article").first()).toContainText(first.text.split("\n")[0]);
    expect(await sideways(page)).toBe(0);

    // Dig Deeper holds what was kept of both sides, and closing it leaves the place as it was.
    await page.getByRole("button", { name: "Open Dig Deeper" }).click();
    const window = page.getByRole("dialog", { name: /^Dig deeper/ });
    await window.getByRole("button", { name: "Everything" }).click();
    await expect(window.getByRole("article")).toHaveCount(11);
    await window.getByRole("button", { name: "Close" }).click();
    await expect(window).toHaveCount(0);

    // A judgement is stored at once, also when two presses follow quickly, and stays when the shelf changes.
    await page.getByRole("button", { name: "Partly" }).click();
    await page.getByRole("button", { name: "Does not fit the question" }).first().click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const judged = () => asked.filter((q) => q.ask === "judge");
    await expect.poll(judged).toEqual([
      { ask: "judge", id: "question-2", shelf: "prabhupada", mark: "partly", note: null, unfit: null },
      { ask: "judge", id: "question-2", shelf: "prabhupada", mark: "partly", note: null, unfit: [1] },
    ]);
    await page.getByRole("button", { name: /Previous ācāryas/ }).click();
    await expect(page.getByRole("article").first()).toContainText("Translated by");
    await expect(page.getByRole("button", { name: "Partly" })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("group", { name: "Whose words" }).getByRole("button", { name: /Prabhupāda/ }).click();
    await expect(page.getByRole("button", { name: "Partly" })).toHaveAttribute("aria-pressed", "true");

    // A note that is still being typed is not lost by going on.
    await page.getByRole("button", { name: "Note", exact: true }).click();
    await page.getByLabel("Your note").fill("The second one is about something else.");
    await page.getByRole("button", { name: "Next →" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Why do we suffer?" })).toBeVisible();
    await expect.poll(() => judged().at(-1)?.note).toBe("The second one is about something else.");

    // The phone's own Back leads through the questions to the list.
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "What is the soul?" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("button", { name: /Why do we suffer\?/ })).toBeVisible();
  });
}
