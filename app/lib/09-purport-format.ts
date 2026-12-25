/**
 * 09-purport-format.ts — What is not printed of a stored text
 *
 * Two pure helpers for the answer page: the closing line of a chapter's purports
 * and broken spacing are left out. No word and no number of a passage is touched.
 */

/**
 * Removes the "Thus end(s) the Bhaktivedanta purports …" closing footer.
 * The footer always begins a line and runs to the end of the text. SB uses
 * "…of the [Canto], [Chapter]…", CC uses "…to Śrī Caitanya-caritāmṛta…".
 * Some rows are ONLY the footer — guard so we never return blank text.
 */
export function stripPurportBoilerplate(text: string): string {
  if (!text) return "";
  const stripped = text
    .replace(/\n?\s*Thus ends? the Bhaktivedanta purports[\s\S]*$/i, "")
    .trimEnd();
  return stripped.length < 5 ? text : stripped;
}

/**
 * Leaves out broken spacing inside a line, and nothing else. Every "\n" stays.
 * A number at the start of a line is printed: in the library it is the number of
 * a verse ("25. Seeing Your mouth …") or of a point in a list or a letter.
 */
export function cleanDisplayText(text: string): string {
  if (!text) return "";
  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/g, ""))
    .join("\n");
}
