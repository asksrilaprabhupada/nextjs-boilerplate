/**
 * doorway-memory.spec.ts — The doorway stays light enough for a tablet
 *
 * Chrome on Android gives a page 256 MB for its layers. On a sharp tablet one
 * layer as large as the screen takes about 20 MB, and what no longer fits is left
 * out: the owner's tablet showed photographs cut off with a hard edge (29 December
 * 2026). No error is reported then, so this test measures it, at the two moments
 * when most layers stand: while the first photograph becomes sharp, and while the
 * second one melts in.
 */
import { expect, test, type CDPSession } from "@playwright/test";

const TABLET = { width: 1472, height: 798 };

/** Three of these are one plain colour and cost nothing; the browser does not say which. */
const MOST_SCREENS = 9;

interface Layer { width: number; height: number; drawsContent: boolean }

/** All layers together, counted in screens: a layer of half the screen is 0.5. */
async function screensOfLayers(cdp: CDPSession): Promise<number> {
  const layers = await new Promise<Layer[]>((resolve) => {
    const listen = (event: { layers?: Layer[] }) => {
      if (!event.layers) return;
      cdp.off("LayerTree.layerTreeDidChange", listen);
      resolve(event.layers);
    };
    cdp.on("LayerTree.layerTreeDidChange", listen);
    void cdp.send("LayerTree.enable");
  });
  await cdp.send("LayerTree.disable");
  const seen = (layer: Layer) => Math.min(layer.width, TABLET.width) * Math.min(layer.height, TABLET.height);
  return layers.filter((l) => l.drawsContent).reduce((sum, l) => sum + seen(l), 0) / (TABLET.width * TABLET.height);
}

test("the opening photographs need little enough memory for a sharp tablet", async ({ browser }) => {
  const context = await browser.newContext({ viewport: TABLET, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-door-photo", "");
  await expect(page.locator("html")).toHaveAttribute("data-door-words", "");
  const cdp = await context.newCDPSession(page);
  const arrival = await screensOfLayers(cdp);
  expect(arrival, "something was measured").toBeGreaterThan(3);
  expect(arrival, "while the first photograph becomes sharp").toBeLessThan(MOST_SCREENS);

  await expect(page.locator(".asp-ph:visible")).toHaveCount(2, { timeout: 12_000 });
  expect(await screensOfLayers(cdp), "while the second one melts in").toBeLessThan(MOST_SCREENS);
  await context.close();
});
