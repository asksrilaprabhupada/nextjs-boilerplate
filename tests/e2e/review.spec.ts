/**
 * The visit book in a real browser: what an answer page tells, that somebody can
 * say no, and the owner's review page on a phone and on a computer. Every search
 * and every stored question is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import type { KeptAnswer, OneQuestion, Overview, QuestionList, Totals } from "@/app/lib/43-review";
import { ADVANCED_RESULT, CLEAN_RESPONSIVE_SEARCH_RESULT, RESPONSIVE_TEST_QUERY, resultEventStream } from "./fixtures/search-results";

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1366, height: 768 };
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ── what the pages tell ──────────────────────────────────────────────────── */

/** Everything the page tells the visit book, in order. */
async function listen(page: Page): Promise<Record<string, unknown>[]> {
  const told: Record<string, unknown>[] = [];
  await page.route("**/api/visit", (route) => {
    told.push(JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown>);
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/search?**", (route) => new URL(route.request().url()).searchParams.has("warm")
    ? route.fulfill({ status: 204 })
    : route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT) }));
  return told;
}

test("an answer tells that it was seen, how far, and what was opened, each once", async ({ page }) => {
  const told = await listen(page);
  await page.goto(`/search?q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`);
  await expect(page.getByRole("article").first()).toBeVisible();
  const id = CLEAN_RESPONSIVE_SEARCH_RESULT.requestId;
  await expect.poll(() => told).toContainEqual({ id, shelf: "prabhupada", act: "seen", nr: null });
  expect(told[0]).toEqual({ page: "/search", from: null });

  const copy = page.getByRole("article").first().getByRole("button", { name: /Copy/ });
  await copy.click();
  await copy.click();
  await page.getByRole("button", { name: "Open Dig Deeper" }).click();
  await expect.poll(() => told).toContainEqual({ id, shelf: "dig", act: "seen", nr: null });
  expect(told.filter((message) => message.act === "copy")).toEqual([{ id, shelf: "prabhupada", act: "copy", nr: 1 }]);
  // Neither the question nor anything that knows the visitor again is told.
  expect(JSON.stringify(told)).not.toContain(RESPONSIVE_TEST_QUERY);
  expect(await page.context().cookies()).toEqual([]);
});

test("the note under the question box leads to a page where somebody can say no", async ({ page }) => {
  await listen(page);
  await page.setViewportSize(PHONE);
  await page.goto("/?entrance=0");
  await page.getByText("saved without your name").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "What we keep" })).toBeVisible();
  expect(await sideways(page)).toBe(0);

  await page.getByRole("button", { name: "Do not save my visits" }).click();
  const chosen = page.getByRole("button", { name: "Nothing of your visits is saved" });
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
  expect(await page.context().cookies()).toMatchObject([{ name: "asp-private", value: "1" }]);
  await page.reload();
  await chosen.click();
  await expect(page.getByRole("button", { name: "Do not save my visits" })).toBeVisible();
  expect(await page.context().cookies()).toEqual([]);
});

/* ── the review page ──────────────────────────────────────────────────────── */

const TOTALS: Totals = {
  visitors: 12, pages: 40, questions: 31, filtered: 4, trouble: 3, failed: 1, missing: 1, nothing: 1,
  median_ms: 2900, reviewed: 5, good: 3, partly: 1, wrong: 1,
};
const OVERVIEW: Overview = {
  totals: TOTALS, before: { ...TOTALS, visitors: 9, questions: 20 }, first: "2026-12-20T08:00:00Z",
  days: [{ day: "2026-12-24", visitors: 5, questions: 11 }, { day: "2026-12-25", visitors: 7, questions: 20 }],
  hours: Array.from({ length: 24 }, (_, hour) => hour % 5),
  asked: [{ words: "What is the soul?", times: 3, id: "question-1" }], topics: [{ name: "The soul", times: 5 }],
  countries: [{ name: "DE", times: 9 }], devices: [{ name: "Phone · Android", times: 9 }], came_from: [{ name: "google.com", times: 2 }],
  pages: [{ name: "/", times: 20 }], steps: { seen: 28, whole: 9, read: 6, dig: 5, acharyas: 7, open: 4, copy: 2, reach: 6 },
  books: [{ name: "Made-up Book", times: 12 }], opened: [{ name: "Made-up Book 1.1", times: 2 }],
};
const answer = (over: Partial<KeptAnswer> = {}): KeptAnswer =>
  ({ state: "ok", code: null, ms: 2900, passages: 2, more: 2, seen: true, reach: 2, mark: null, note: null, unfit: null, ...over });
const question = (nr: number, words: string): OneQuestion => ({
  id: `question-${nr}`, at: `2026-12-25T1${nr}:05:00Z`, words, corrected: null, topics: [{ name: "The soul", side: "understanding" }], filters: null,
  country: "DE", device: "Phone · Android", own: false, answers: { prabhupada: answer(), acharyas: answer({ seen: false, reach: null }) },
  came_from: null, exact: { prabhupada: CLEAN_RESPONSIVE_SEARCH_RESULT, acharyas: ADVANCED_RESULT },
  acts: [{ at: `2026-12-25T1${nr}:05:03Z`, shelf: "prabhupada", act: "seen", nr: null }], same_visitor: [],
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
