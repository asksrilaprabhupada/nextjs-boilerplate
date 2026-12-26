/**
 * voice.spec.ts — Asking by voice, with a made-up microphone
 *
 * The page's own listener is played by the test. First record, then write (the
 * owner, 26 December 2026): the recording ends when the visitor says so, is
 * never thrown away unheard, and can be played when no words came out.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LISTENER_RATE, wavFile } from "../../app/lib/32-voice-question";
import { SCREENS } from "./fixtures/screens";

/** Five seconds of a very quiet tone that comes and goes, as on a poor microphone. */
const MICROPHONE = join(tmpdir(), "asp-voice-test.wav");
writeFileSync(MICROPHONE, Buffer.from(wavFile(
  Float32Array.from({ length: LISTENER_RATE * 5 }, (_, i) => 0.004 * Math.sin(i * 0.2) * Math.abs(Math.sin(i / 3_000))),
)));

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${MICROPHONE}`],
  },
});

const QUESTION = "Why do devotees fast on ekadashi?";

/** Plays our listener; returns the recordings that reached it. */
async function playListener(page: Page, text: string, status = 200) {
  const recordings: { kind: string; loudest: number; seconds: number }[] = [];
  await page.route("**/api/listen", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ready: false } });
    const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
    let loudest = 0;
    for (let at = 44; at + 1 < body.length; at += 2) loudest = Math.max(loudest, Math.abs(body.readInt16LE(at)) / 32_768);
    recordings.push({ kind: route.request().headers()["content-type"], loudest, seconds: (body.length - 44) / 2 / LISTENER_RATE });
    return route.fulfill({ status, json: status === 200 ? { text } : { error: "listener_down" } });
  });
  return recordings;
}

/** Presses the microphone, speaks for some seconds, and presses "I have finished". */
async function speak(page: Page, ms = 3_000) {
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await expect(page.getByText("I am listening.")).toBeVisible();
  await page.waitForTimeout(ms);
  await page.getByRole("button", { name: "I have finished" }).click();
}

test("records until the visitor has finished, makes a quiet voice louder, and writes it into the box", async ({ page }) => {
  const recordings = await playListener(page, QUESTION);
  await page.goto("/?entrance=0");
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await expect(page.locator(".asp-mw-words")).toHaveText("0:02");
  expect(recordings).toHaveLength(0);
  await expect(page.locator(".asp-mw-note")).toContainText("Microphone: ");
  await expect.poll(() => page.locator(".asp-bars").evaluate((bars) => Number(getComputedStyle(bars).getPropertyValue("--voice")))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "I have finished" }).click();
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION);
  expect(recordings).toHaveLength(1);
  expect(recordings[0].kind).toBe("audio/wav");
  expect(recordings[0].seconds).toBeGreaterThan(1.5);
  expect(recordings[0].loudest).toBeGreaterThan(0.08);
});

test("the button that ends the recording is seen without scrolling on every screen", async ({ page }) => {
  await playListener(page, QUESTION);
  await page.goto("/?entrance=0");
  await page.getByRole("button", { name: "Ask by voice" }).click();
  const finished = page.getByRole("button", { name: "I have finished" });
  for (const { name, width, height } of SCREENS) {
    await page.setViewportSize({ width, height });
    await expect(finished, name).toBeInViewport({ ratio: 1 });
  }
});

test("nothing depends on measuring the sound while it is recorded", async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class { constructor() { throw new Error("no sound system"); } } as unknown as typeof AudioContext;
  });
  const recordings = await playListener(page, QUESTION);
  await page.goto("/?entrance=0");
  await speak(page);
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION);
  expect(recordings).toHaveLength(1);
});

test("sends the recording as it is where the browser cannot open it", async ({ page }) => {
  await page.addInitScript(() => {
    OfflineAudioContext.prototype.decodeAudioData = () => Promise.reject(new Error("not this kind"));
  });
  const recordings = await playListener(page, QUESTION);
  await page.goto("/?entrance=0");
  await speak(page);
  await expect(page.locator("#asp-q-ask")).toHaveValue(QUESTION);
  expect(recordings[0].kind).toContain("audio/webm");
});

test("no words: the recording can be played, and one line tells what it holds", async ({ page }) => {
  await playListener(page, "");
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function play() { document.title = `played ${this.src.slice(0, 5)}`; };
  });
  await page.goto("/?entrance=0");
  await speak(page);
  await expect(page.getByText("I found no words in the recording.")).toBeVisible();
  await expect(page.locator(".asp-mw-note")).toContainText(/Recorded [34] seconds, loudness [\d.]+ of 100, microphone “.+”\./);
  await page.getByRole("button", { name: "Play my recording" }).click();
  await expect(page).toHaveTitle("played blob:");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("I am listening.")).toBeVisible();
});

test("a microphone without any sound is named as the reason, and nothing is sent", async ({ page }) => {
  const recordings = await playListener(page, QUESTION);
  await page.addInitScript(() => {
    const open = OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData = async function decode(file: ArrayBuffer) {
      const sound = await open.call(this, file);
      sound.getChannelData(0).fill(0);
      return sound;
    };
  });
  await page.goto("/?entrance=0");
  await speak(page, 1_500);
  await expect(page.getByText("No sound came from your microphone.")).toBeVisible();
  expect(recordings).toHaveLength(0);
});
