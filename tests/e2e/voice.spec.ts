/**
 * voice.spec.ts — Asking by voice, with a made-up microphone (a beeping one)
 *
 * The page's own listener is played by the test. What matters here: a recording
 * is never thrown away unheard. On 26 December 2026 the page did that on a real
 * phone and a real laptop: it could not measure the loudness, took that for
 * silence, and said "I could not hear you" without sending anything.
 */
import { expect, test, type Page } from "@playwright/test";

test.use({
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

const QUESTION = "Why do devotees fast on ekadashi?";

/** Plays our listener; returns the sizes of the recordings that reached it. */
async function playListener(page: Page, answer: { status?: number; body: object }, ready = true) {
  const recordings: number[] = [];
  await page.route("**/api/listen", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ready } });
    recordings.push(route.request().postDataBuffer()?.length ?? 0);
    return route.fulfill({ status: answer.status ?? 200, json: answer.body });
  });
  return recordings;
}

/** The loudness meter sees nothing at all, as with a sound system that sleeps. */
const blindMeter = () => {
  AnalyserNode.prototype.getFloatTimeDomainData = (wave) => void wave.fill(0);
};

async function speak(page: Page) {
  await page.goto("/?entrance=0");
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await expect(page.getByText("Listening. Speak your question.")).toBeVisible();
}

test("a recording is sent even when the page cannot measure the sound", async ({ page }) => {
  await page.addInitScript(blindMeter);
  const recordings = await playListener(page, { body: { text: QUESTION } });
  await speak(page);
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION, { timeout: 25_000 });
  expect(recordings).toHaveLength(1);
  expect(recordings[0]).toBeGreaterThan(1_000);
});

test("'I have finished' ends the recording at once", async ({ page }) => {
  await page.addInitScript(blindMeter);
  const recordings = await playListener(page, { body: { text: QUESTION } });
  await speak(page);
  await page.waitForTimeout(1_000);
  await page.getByRole("button", { name: "I have finished" }).click();
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION, { timeout: 3_000 });
  expect(recordings).toHaveLength(1);
});

test("records although the first look for our listener failed", async ({ page }) => {
  const recordings = await playListener(page, { body: { text: QUESTION } }, false);
  await speak(page);
  await page.waitForTimeout(1_000);
  await page.getByRole("button", { name: "I have finished" }).click();
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION, { timeout: 3_000 });
  expect(recordings).toHaveLength(1);
});

test("a microphone without any sound is named as the reason", async ({ page }) => {
  await playListener(page, { body: { text: "", silent: true } });
  await speak(page);
  await page.waitForTimeout(1_000);
  await page.getByRole("button", { name: "I have finished" }).click();
  await expect(page.getByText("No sound came from your microphone.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
