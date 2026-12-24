/**
 * 03-embed.ts — Voyage query embeddings (voyage-context-4, 1024-dim)
 *
 * Turns questions into 1024-number vectors made by the same model as the
 * vectors stored in the library, which is what makes search by meaning work.
 * embedQueries() sends any number of questions in ONE call (each is its own
 * one-piece document).
 */

const VOYAGE_URL = "https://api.voyageai.com/v1/contextualizedembeddings";
export const VOYAGE_CONTEXT_MODEL = "voyage-context-4";
const EXPECTED_DIMS = 1024;
/** A question is embedded in well under a second. Past this, go on without. */
const TIMEOUT_MS = 6_000;

/**
 * Embeds many queries in a single Voyage call. Returns one vector per input,
 * in input order; a failed call (or a dim mismatch on an entry) yields [] for
 * the affected entries, so callers can go on without the search by meaning.
 */
export async function embedQueries(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const empty = texts.map(() => [] as number[]);

  const key = process.env.VOYAGE_API_KEY;
  if (!key) {
    console.error("VOYAGE_API_KEY is not set");
    return empty;
  }

  let res: Response;
  try {
    res = await fetch(VOYAGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        inputs: texts.map((t) => [t]), // one document per query, one chunk each
        model: VOYAGE_CONTEXT_MODEL,
        input_type: "query", // queries use "query"; stored docs used "document"
        output_dimension: EXPECTED_DIMS,
        output_dtype: "float",
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error("Voyage embed request failed:", err);
    return empty;
  }

  if (!res.ok) {
    console.error(`Voyage embed error ${res.status}: ${await res.text()}`);
    return empty;
  }

  const data = await res.json().catch(() => null);
  // Contextualized-embeddings response shape:
  //   { data: [ { index, data: [ { embedding: number[] } ] } ] }
  // Entries carry their input index — map by it in case order ever differs.
  const byIndex = new Map<number, number[]>();
  for (let i = 0; i < (data?.data?.length ?? 0); i++) {
    const entry = data.data[i];
    const idx = typeof entry?.index === "number" ? entry.index : i;
    byIndex.set(idx, entry?.data?.[0]?.embedding ?? []);
  }

  return texts.map((_, i) => {
    const values = byIndex.get(i) ?? [];
    if (values.length !== EXPECTED_DIMS) {
      if (values.length > 0) {
        console.error(`Voyage dim mismatch at input ${i}: expected ${EXPECTED_DIMS}, got ${values.length}.`);
      }
      return [];
    }
    return values;
  });
}
