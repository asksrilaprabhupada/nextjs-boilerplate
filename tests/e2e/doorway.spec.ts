/**
 * doorway.spec.ts — The opening photographs stand still, and the ācāryas' books
 * open in a window
 *
 * The doorway is watched on every frame while its fonts arrive late, as they do
 * on a slow phone: nothing that can be seen may change its place.
 */
import { expect, test } from "@playwright/test";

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
        for (const selector of [".asp-ph", ".asp-ph-sharp", ".asp-door-ask", ".asp-door-title", ".asp-door-verses"]) {
          for (const element of document.querySelectorAll(selector)) {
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
    // Until the second photograph stands.
    await expect(page.locator(".asp-door-pass")).toHaveCount(1, { timeout: 30_000 });
    await page.waitForTimeout(4500);
    const seen = await page.evaluate(() =>
      Object.fromEntries(Object.entries((window as unknown as { seen: Record<string, Set<string>> }).seen).map(([k, v]) => [k, [...v]])),
    );
    for (const selector of [".asp-ph", ".asp-door-ask", ".asp-door-title", ".asp-door-verses"]) {
      expect(seen[selector], selector).toHaveLength(1);
    }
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

    await page.getByRole("button", { name: "And 17 more writers" }).click();
    await expect(page.getByRole("dialog", { name: "17 more writers" }).getByText("Jayadeva Gosvāmī")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
