/**
 * 09-purport-format.ts — What is not printed of a stored text
 *
 * Two pure helpers for the answer page: the closing line of a chapter's purports
 * and stray signs of the copying are left out. No word of a passage is touched.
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
 * Strips MECHANICAL artifacts from displayed text — a leaked leading paragraph
 * number at the start of a line (a stray "42)" / "42." / "42]") and broken
 * intra-line whitespace — without touching wording. Works line by line and
 * PRESERVES the "\n" boundaries and line count, so character offsets computed
 * against the cleaned string stay valid for matched-line highlighting. This is
 * cleanup ONLY: it never drops, reorders, hides, or judges a passage. Parenthesised
 * list markers like "(1)" are left intact (only bare leading enumerators are stray).
 */
export function cleanDisplayText(text: string): string {
  if (!text) return "";
  return text
    .split("\n")
    .map((line) =>
      line
        .replace(/^(\s*)\d{1,4}[)\].]\s+/, "$1") // leaked leading enumerator
        .replace(/[ \t]{2,}/g, " ")              // collapse broken whitespace
        .replace(/[ \t]+$/g, ""),                // trailing whitespace
    )
    .join("\n");
}
