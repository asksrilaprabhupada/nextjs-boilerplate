/**
 * "Why this matters" in a real browser: the window behind the short notes, on Śrīla
 * Prabhupāda's side and on the previous ācāryas', at the size of a small phone up to
 * a computer. Every search is a made-up fixture.
 */
import { expect, test, type Page } from "@playwright/test";
import { ADVANCED_RESULT, CLEAN_RESPONSIVE_SEARCH_RESULT, RESPONSIVE_TEST_QUERY, resultEventStream } from "./fixtures/search-results";

const QUESTION = `q=${encodeURIComponent(RESPONSIVE_TEST_QUERY)}`;
const HIS_PAGE = `/search?${QUESTION}`;
const THEIR_PAGE = `/advanced?${QUESTION}`;

async function open(page: Page, address: string) {
  await page.route("**/api/search?**", (route) => {
    if (new URL(route.request().url()).searchParams.has("warm")) return route.fulfill({ status: 204 });
    const body = resultEventStream(CLEAN_RESPONSIVE_SEARCH_RESULT)
      .replace("event: done", `event: acharyas\ndata: ${JSON.stringify(ADVANCED_RESULT)}\n\nevent: done`);
    return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body });
  });
  await page.goto(address);
}

const why = (page: Page) => page.getByRole("button", { name: "Why this matters" });
const pop = (page: Page) => page.getByRole("dialog", { name: "Before you follow a passage" });

test("the note asks for the guru, and its window says why", async ({ page }) => {
  await open(page, HIS_PAGE);
  await expect(page.locator(".asp-disc-short")).toContainText("speak with your dīkṣā-guru or śikṣā-guru before you follow it");
  await expect(pop(page)).toHaveCount(0);

  await why(page).first().click();
  for (const words of ["Read each one in full, on Vedabase or in the book.", "This website only gives you direction.", "discuss it with your dīkṣā-guru", "śikṣā-guru (who guides and instructs you)", "ask a senior devotee you trust"]) {
    await expect(pop(page)).toContainText(words);
  }
  // His sentences, exactly as they stand in the library.
  await expect(pop(page).locator("blockquote p")).toHaveText([
    "Nor by independent study of books of knowledge can one progress in spiritual life. One has to approach a bona fide spiritual master to receive the knowledge.",
    "There is no difference between the shelter-giving Supreme Lord and the initiating and instructing spiritual masters.",
  ]);

  await pop(page).getByRole("button", { name: "I understand" }).click();
  await expect(pop(page)).toHaveCount(0);
  await expect(why(page).first()).toBeFocused();
  await why(page).first().click();
  await page.keyboard.press("Escape");
  await expect(pop(page)).toHaveCount(0);
});

test("on the ācāryas' page it speaks of translated books, not of talks and Vedabase", async ({ page }) => {
  await open(page, THEIR_PAGE);
  await why(page).click();
  await expect(pop(page)).toContainText("They are short parts of books, in English translation.");
  await expect(pop(page).locator(".asp-why-points")).not.toContainText("Vedabase");
  await pop(page).getByRole("button", { name: "Close" }).click();
  await expect(pop(page)).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [390, 844], [820, 1180], [1366, 600], [1920, 1080]]) {
  test(`the window fits ${width} x ${height}, and its button is always seen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, HIS_PAGE);
    await why(page).first().click();
    await expect(pop(page).getByRole("button", { name: "I understand" })).toBeInViewport({ ratio: 1 });
    await expect(pop(page).getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
    const cut = await pop(page).evaluate((box) => {
      const scroll = box.querySelector(".asp-why-scroll")!;
      return Math.max(box.scrollWidth - box.clientWidth, scroll.scrollWidth - scroll.clientWidth);
    });
    expect(cut).toBeLessThanOrEqual(0);
    // On a computer nothing has to be scrolled, also on a low laptop screen.
    if (width >= 960) expect(await pop(page).locator(".asp-why-scroll").evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
    await pop(page).locator("blockquote").last().scrollIntoViewIfNeeded();
    await expect(pop(page).locator("blockquote").last()).toBeInViewport();
  });
}
