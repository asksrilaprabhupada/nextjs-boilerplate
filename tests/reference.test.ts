/** Which verses a visitor has named, and when the input is nothing but a name. */
import { describe, expect, it } from "vitest";
import { isBareReference, verseAddressesIn } from "@/app/lib/search-v2/reference";

const found = (q: string) => verseAddressesIn(q).map((a) => `${a.place} ${a.verse}`);

describe("a written reference", () => {
  it.each([
    ["BG 2.13", "bg/2 13"],
    ["Bg. 2.13", "bg/2 13"],
    ["bhagavad gita 2.13", "bg/2 13"],
    ["Bhagavad-gītā As It Is 18.66", "bg/18 66"],
    ["gita chapter 2 verse 13", "bg/2 13"],
    ["SB 1.2.6", "sb/1/2 6"],
    ["Śrīmad-Bhāgavatam 10.14.8", "sb/10/14 8"],
    ["CC Madhya 8.128", "cc/madhya/8 128"],
    ["Cc. Ādi 1.1", "cc/adi/1 1"],
    ["Isopanisad mantra 1", "iso 1"],
    ["NOI 1", "noi 1"],
  ])("%s → %s", (query, address) => {
    expect(found(query)).toEqual([address]);
    expect(isBareReference(query)).toBe(true);
  });

  it("is found inside a question, which stays a question", () => {
    const query = "what does BG 18.66 mean about surrender?";
    expect(found(query)).toEqual(["bg/18 66"]);
    expect(isBareReference(query)).toBe(false);
  });

  it("may name several verses", () => {
    expect(found("compare BG 2.13 and BG 2.20")).toEqual(["bg/2 13", "bg/2 20"]);
  });

  it.each([
    "how to control the mind",
    "gita 700 verses",
    "BG 2",
    "what did he say in 1972",
    "16 rounds of chanting",
  ])("%s names no verse", (query) => {
    expect(found(query)).toEqual([]);
    expect(isBareReference(query)).toBe(false);
  });
});
