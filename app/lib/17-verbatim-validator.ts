/**
 * 17-verbatim-validator.ts — How two copies of the same words are compared
 *
 * search-v2/verify.ts checks every passage it shows in full against the
 * library's own paragraphs. Quotation marks, dashes and spaces may be written
 * differently in the two; words may not.
 */

/** Cosmetic-only normalization: NFC + quote/dash glyphs + NBSP + whitespace. */
export function normalizeVerbatim(s: string): string {
  return (s || "")
    .normalize("NFC")
    .replace(/[‘’‚ʼ]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
