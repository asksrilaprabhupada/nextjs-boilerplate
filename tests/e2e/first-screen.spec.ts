/**
 * first-screen.spec.ts — Everything of the first screen is seen without scrolling
 *
 * On the owner's laptop the search box stood below the edge of the screen. The
 * photograph, the name, the whole box, the example questions and the line about
 * privacy must stand on the first screen of every device.
 */
import { expect, test } from "@playwright/test";
import { SCREENS } from "./fixtures/screens";

const PARTS = [".asp-portrait", ".asp-ask-line", ".asp-word", ".asp-box", ".asp-ex", ".asp-keeps"];

test("the photograph, the name and the whole search box stand on every screen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?entrance=0");
  await page.evaluate(() => document.fonts.ready);
  for (const { name, width, height } of SCREENS) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate((parts) => {
      const box = (selector: string) => {
        const { top, bottom, left, right } = document.querySelector(selector)!.getBoundingClientRect();
        return { top, bottom, left, right };
      };
      const presses = [...document.querySelectorAll(".asp-ask-form button, .asp-ex")].map((e) => (e as HTMLElement).offsetHeight);
      return {
        parts: parts.map((selector) => ({ selector, ...box(selector) })),
        smallest: Math.min(...presses),
        letters: parseFloat(getComputedStyle(document.querySelector(".asp-qwrap input")!).fontSize),
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    }, PARTS);
    for (const part of seen.parts) {
      expect(part.top, `${name}: ${part.selector} begins on the screen`).toBeGreaterThanOrEqual(0);
      expect(part.bottom, `${name}: ${part.selector} ends on the screen`).toBeLessThanOrEqual(height);
      expect(part.left, `${name}: ${part.selector} left`).toBeGreaterThanOrEqual(0);
      expect(part.right, `${name}: ${part.selector} right`).toBeLessThanOrEqual(width);
    }
    // One under the other, never over one another (a phone held sideways has two beside each other).
    const from = name === "phone sideways" ? 1 : 0;
    for (let i = from + 1; i < PARTS.length - from; i += 1) {
      expect(seen.parts[i].top, `${name}: ${PARTS[i]} under ${PARTS[i - 1]}`).toBeGreaterThanOrEqual(seen.parts[i - 1].bottom - 1);
    }
    expect(seen.smallest, `${name}: what is pressed stays large enough`).toBeGreaterThanOrEqual(44);
    expect(seen.letters, `${name}: the question stays readable`).toBeGreaterThanOrEqual(16);
    expect(seen.sideways, `${name}: nothing to scroll sideways`).toBe(0);
  }
});
