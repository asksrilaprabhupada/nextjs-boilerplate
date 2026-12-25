/**
 * 10-passage-fold.ts — The words of a question, and when a passage is long
 *
 * Pure, dependency-free helpers shared by the search (which sends the words of the
 * question with every answer) and by the page (which marks the line closest to
 * them, app/lib/47-closest-line.ts). Comparison does not care about accents:
 * "sraddha" and "śrāddha", "Krishna" and "Kṛṣṇa" are one word.
 */

/** A passage up to this length is shown whole; a longer one opens with its beginning and a button. */
export const FOLD_CUTOFF_CHARS = 2800;

/* ─────────────────────────── Diacritic-insensitive matching ─────────────────────────── */

/**
 * Whole-word transliteration pairs that NFD-stripping alone can't converge
 * (e.g. "Krishna" → "krisna" vs "Kṛṣṇa" → "krsna"). Small and curated: a
 * word that is not in this map is simply compared as it is.
 */
const TRANSLIT_MAP: Record<string, string> = {
  krishna: "krsna", krsna: "krsna", krishn: "krsna",
  vishnu: "visnu", visnu: "visnu",
  shiva: "siva", siva: "siva",
  shraddha: "sraddha", sraddha: "sraddha",
  chaitanya: "caitanya", caitanya: "caitanya",
};

/**
 * Lowercases, strips diacritics (NFD + remove combining marks), folds a few
 * common transliteration spellings, so "śrāddha" and "sraddha" — and "Kṛṣṇa"
 * and "Krishna" — compare equal. Perfection is not required.
 */
export function normalizeForMatch(s: string): string {
  const base = (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (!base) return base;
  // Curated whole-word folding first (handles spellings NFD can't converge, e.g.
  // "krishna" → "krsna"), then a generic "sh" → "s" pass with a final re-check.
  if (TRANSLIT_MAP[base]) return TRANSLIT_MAP[base];
  const folded = base.replace(/sh/g, "s");
  return TRANSLIT_MAP[folded] || folded;
}

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "yours", "what", "whats",
  "who", "whom", "why", "how", "when", "where", "which", "that", "this", "these",
  "those", "with", "from", "about", "does", "did", "was", "were", "have", "has",
  "had", "can", "could", "should", "would", "will", "shall", "may", "might", "must",
  "into", "onto", "upon", "over", "under", "than", "then", "they", "them", "their",
  "his", "her", "him", "she", "its", "our", "out", "off", "all", "any", "some",
  "srila", "prabhupada", "say", "says", "said", "teach", "teaches", "explain",
  "explains", "tell", "talk", "regarding", "concerning",
]);

/**
 * Extracts the telling words of a question, to find the line closest to it: lowercased
 * word tokens (diacritics preserved for display matching), minus short stopwords.
 */
export function extractQueryTerms(query: string): string[] {
  const tokens = (query || "").toLowerCase().match(/[\p{L}̀-ͯ]+/gu) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.length < 3) continue;
    if (STOPWORDS.has(tok)) continue;
    const norm = normalizeForMatch(tok);
    if (!norm || norm.length < 3) continue;
    // Also drop stopwords whose diacritic form slipped past the raw check — e.g.
    // "Prabhupāda" → "prabhupada" — so the speaker's own name never becomes a
    // search term that matches every "Prabhupāda:" dialogue label.
    if (STOPWORDS.has(norm)) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(tok);
  }
  return out;
}
