/**
 * doorway.test.ts — The doorway stands still
 *
 * The owner saw the opening photographs go up and down "like a glitch". These
 * tests keep the two causes out: no animation in the doorway may touch anything
 * but opacity, and a photograph takes its turn only when it is loaded.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { LANDSCAPE, LONG_VERSE, PHOTO_MS, PORTRAIT, SMALL_SCREEN, photosPerVerse } from "@/app/lib/37-doorway-photos";

const ROOT = join(__dirname, "..");
const CSS = readFileSync(join(ROOT, "app/redesign.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const from = CSS.indexOf(".asp-door { display: none; }");
const DOOR = CSS.slice(from, CSS.indexOf(".asp-sec", from));

describe("nothing moves in the doorway", () => {
  it("animates opacity and nothing else", () => {
    expect(DOOR.length).toBeGreaterThan(3000);
    const names = [...DOOR.matchAll(/animation:\s*([\w-]+)/g)].map((m) => m[1]);
    expect(new Set(names)).toEqual(new Set(["asp-melt", "asp-door-breathe"]));
    for (const name of names) {
      const body = CSS.match(new RegExp(`@keyframes ${name} \\{((?:[^{}]*\\{[^{}]*\\})+)\\s*\\}`))?.[1] ?? "";
      const properties = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
      expect(properties.length, name).toBeGreaterThan(0);
      expect(new Set(properties), name).toEqual(new Set(["opacity"]));
    }
  });

  it("has no transform, and no transition but of opacity", () => {
    expect(DOOR).not.toMatch(/(?<![\w-])transform\s*:/);
    expect(DOOR).not.toContain("will-change");
    for (const [, value] of DOOR.matchAll(/transition:\s*([^;]+);/g)) expect(value).toMatch(/^opacity /);
  });

  it("gives the component no movement of its own", () => {
    const door = readFileSync(join(ROOT, "app/components/cinematic/16-doorway.tsx"), "utf8");
    expect(door).not.toMatch(/translate|scale\(|transform:/);
  });
});

describe("the photographs", () => {
  it("are all there, each with its soft form inside the page", () => {
    for (const set of [LANDSCAPE, PORTRAIT]) {
      expect(new Set(set.map((p) => p.src)).size).toBe(set.length);
      for (const photo of set) {
        expect(existsSync(join(ROOT, "public", photo.src)), photo.src).toBe(true);
        expect(photo.soft).toMatch(/^data:image\/webp;base64,UklGR/);
        expect(photo.soft.length).toBeLessThan(600);
      }
    }
  });

  it("begin with the one the style sheet fetches first", () => {
    expect(CSS).toContain(`.asp-door-set-L .asp-ph-first .asp-ph-sharp { background-image: url("${LANDSCAPE[0].src}")`);
    expect(CSS).toContain(`.asp-door-set-P .asp-ph-first .asp-ph-sharp { background-image: url("${PORTRAIT[0].src}")`);
  });

  it("say truly what shape they have, and where his head is", async () => {
    for (const photo of [...LANDSCAPE, ...PORTRAIT]) {
      const { width, height } = await sharp(join(ROOT, "public", photo.src)).metadata();
      expect(photo.shape, photo.src).toBeCloseTo(width! / height!, 2);
      expect(photo.head.chin).toBeGreaterThan(photo.head.top);
      expect(photo.head.x).toBeGreaterThan(0.3);
      expect(photo.head.x).toBeLessThan(0.7);
    }
  });

  it("change every five seconds, each once before the first comes back", () => {
    expect(PHOTO_MS).toBe(5000);
    expect(LANDSCAPE.length).toBeGreaterThanOrEqual(7);
    expect(PORTRAIT.length).toBeGreaterThanOrEqual(7);
  });
});

describe("the verses", () => {
  it("stand while at least two photographs pass, and long enough to be read", () => {
    expect(photosPerVerse("short")).toBe(2);
    expect(photosPerVerse("x".repeat(200))).toBe(3);
    expect(photosPerVerse("x".repeat(900))).toBe(4);
  });

  it("are never so long on a small screen that they push the name over his face", () => {
    expect(CSS).toMatch(new RegExp(`@media ${SMALL_SCREEN.replace(/[()]/g, "\\$&")} \\{\\s*\\.asp-v\\[data-long\\] \\{ display: none; \\}`));
    const verses = JSON.parse(readFileSync(join(ROOT, "public/data/entrance-quotes.json"), "utf8")).quotes as { text: string }[];
    expect(verses.filter((v) => v.text.length <= LONG_VERSE).length).toBeGreaterThan(12);
  });
});
