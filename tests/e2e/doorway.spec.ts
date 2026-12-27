/**
 * doorway.spec.ts — The opening photographs stand still and show his whole head,
 * and the ācāryas' books open in a window
 *
 * The doorway is watched on every frame while its fonts arrive late, as they do
 * on a slow phone: nothing that can be seen may change its place.
 */
import { expect, test } from "@playwright/test";
import { LANDSCAPE, PORTRAIT } from "../../app/lib/37-doorway-photos";
import { resize, SCREENS as DEVICES } from "./fixtures/screens";

test("his whole head stands above the words, in every photograph on every screen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Ask Śrīla Prabhupāda" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const { name, width, height } of DEVICES) {
    await resize(page, width, height);
    const photos = (width >= 768 ? LANDSCAPE : PORTRAIT).map(({ src, shape, head }) => ({ src, shape, head }));
    const places = await page.evaluate((list) => {
      const frame = [...document.querySelectorAll<HTMLElement>(".asp-ph")].find((e) => e.offsetWidth > 0)!;
      const fit = frame.querySelector<HTMLElement>(".asp-ph-fit")!;
      const place = frame.getBoundingClientRect();
      const words = document.querySelector(".asp-door-ask")!.getBoundingClientRect().top;
      return list.map(({ src, shape, head }) => {
        fit.style.setProperty("--shape", String(shape));
        fit.style.setProperty("--head-x", String(head.x));
        fit.style.setProperty("--head-top", String(head.top));
        fit.style.setProperty("--head-chin", String(head.chin));
        const { left, top, width: w, height: h } = fit.getBoundingClientRect();
        return {
          src,
          words,
          shape: w / h,
          crown: top + h * head.top,
          chin: top + h * head.chin,
          middle: (left + w * head.x) / place.width,
          covered: top <= 0.5 && top + h >= place.bottom - 0.5,
        };
      });
    }, photos);
    places.forEach((place, i) => {
      const what = `${name}, ${place.src}`;
      expect(place.crown, `${what}: his head is not cut at the top`).toBeGreaterThan(height * 0.04);
      expect(place.chin, `${what}: the words stand below his face`).toBeLessThan(place.words);
      expect(place.middle, `${what}: he stands near the middle`).toBeGreaterThan(0.3);
      expect(place.middle, `${what}: he stands near the middle`).toBeLessThan(0.7);
      expect(place.covered, `${what}: the photograph reaches from top to bottom`).toBe(true);
      expect(Math.abs(place.shape - photos[i].shape), `${what}: not stretched`).toBeLessThan(0.01);
    });
  }
});

test("the photograph and the name do not wait for the page's own scripts", async ({ page }) => {
  // As on a slow phone, only for ever: none of the page's scripts arrives.
  await page.route("**/_next/static/chunks/*.js", (route) => route.abort());
  for (const [width, src] of [[412, PORTRAIT[0].src], [1536, LANDSCAPE[0].src]] as const) {
    const asked: string[] = [];
    const listen = (request: { url(): string }) => asked.push(new URL(request.url()).pathname);
    page.on("request", listen);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.locator(".asp-ph-sharp:visible")).toHaveCSS("opacity", "1");
    await expect(page.locator(".asp-door-copy > div", { has: page.locator(".asp-door-title") })).toHaveCSS("opacity", "1");
    // Only the photograph this screen shows, not the other set's.
    expect(asked).toContain(src);
    expect(asked).not.toContain(width < 768 ? LANDSCAPE[0].src : PORTRAIT[0].src);
    page.off("request", listen);
  }
  // Whoever comes from inside the website meets no doorway, and loads none of it.
  await page.goto("/?entrance=0");
  expect(await page.evaluate(() => document.documentElement.dataset.doorPhoto)).toBeUndefined();
});

const SCREENS = [
  { name: "phone", size: { width: 412, height: 839 } },
  { name: "laptop", size: { width: 1536, height: 730 } },
] as const;

for (const screen of SCREENS) {
  test(`the doorway shows on arrival and nothing in it moves (${screen.name})`, async ({ page }) => {
    await page.setViewportSize(screen.size);
    await page.route("**/*.woff2", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.continue();
    });
    await page.addInitScript(() => {
      const seen: Record<string, Set<string>> = {};
      (window as unknown as { seen: typeof seen }).seen = seen;
      const watch = () => {
        for (const name of [".asp-ph", ".asp-ph-fit", ".asp-door-ask", ".asp-door-title", ".asp-door-verses"]) {
          for (const element of document.querySelectorAll(name)) {
            // Every photograph has a place of its own, and keeps it.
            const selector = name === ".asp-ph-fit" ? `photo ${element.getAttribute("style")}` : name;
            const box = element.getBoundingClientRect();
            const block = element.closest(".asp-door-copy > *");
            const visible = box.width > 0 && (!block || Number(getComputedStyle(block).opacity) > 0.01);
            if (visible) (seen[selector] ??= new Set()).add([box.x, box.y, box.width, box.height].map((n) => n.toFixed(1)).join(" "));
          }
        }
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });

    await page.goto("/");
    const door = page.getByRole("dialog", { name: "Ask Śrīla Prabhupāda" });
    await expect(door).toBeVisible();
    // Until the second photograph stands over the first, a few seconds later.
    await expect(page.locator(".asp-ph:visible")).toHaveCount(2, { timeout: 12_000 });
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() =>
      Object.fromEntries(Object.entries((window as unknown as { seen: Record<string, Set<string>> }).seen).map(([k, v]) => [k, [...v]])),
    );
    for (const selector of [".asp-ph", ".asp-door-ask", ".asp-door-title", ".asp-door-verses"]) {
      expect(seen[selector], selector).toHaveLength(1);
    }
    const photos = Object.keys(seen).filter((key) => key.startsWith("photo"));
    expect(photos.length).toBeGreaterThanOrEqual(2);
    for (const photo of photos) expect(seen[photo], photo).toHaveLength(1);
    // Never more than two photographs in the page at once.
    expect(await page.locator(".asp-ph:visible").count()).toBe(2);

    await page.mouse.click(200, 200);
    await expect(door).toBeHidden();
    await expect(page.getByRole("searchbox").first()).toBeVisible();
  });

  test(`an ācārya's books open in a window and close again (${screen.name})`, async ({ page }) => {
    await page.setViewportSize(screen.size);
    await page.goto("/?entrance=0");
    const card = page.getByRole("button", { name: /Śrīla Jīva Gosvāmī/ });
    await card.click();
    const jiva = page.getByRole("dialog", { name: "Śrīla Jīva Gosvāmī" });
    await expect(jiva).toBeVisible();
    await expect(jiva.getByText("Tattva-sandarbha")).toBeAttached();
    const height = await jiva.evaluate((window) => (window as HTMLElement).offsetHeight);

    await jiva.getByRole("button", { name: "Next: Śrīla Prabodhānanda Sarasvatī" }).click();
    const next = page.getByRole("dialog", { name: "Śrīla Prabodhānanda Sarasvatī" });
    await expect(next.getByText("Caitanya-candrāmṛta")).toBeVisible();
    // One height for all of them, so nothing jumps on the way.
    expect(await next.evaluate((window) => (window as HTMLElement).offsetHeight)).toBe(height);

    await next.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(card).toBeFocused();

    // The other writers stand on the page with their books, and open the same window.
    await expect(page.getByRole("heading", { name: "167 books of the previous ācāryas" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "And 17 more writers" })).toBeVisible();
    await page.getByRole("button", { name: "Jayadeva Gosvāmī Gīta-govinda" }).click();
    const jayadeva = page.getByRole("dialog", { name: "Jayadeva Gosvāmī" });
    await expect(jayadeva.getByText("Gīta-govinda")).toBeVisible();
    expect(await jayadeva.evaluate((window) => (window as HTMLElement).offsetHeight)).toBe(height);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const unnamed = page.getByRole("button", { name: /Kali-santaraṇa Upaniṣad/ });
    await unnamed.click();
    await expect(page.getByRole("dialog", { name: "Without a named writer" }).getByText("Sātvata-tantra")).toBeVisible();
    await page.keyboard.press("Escape");
    // Nothing on the page is wider than the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
