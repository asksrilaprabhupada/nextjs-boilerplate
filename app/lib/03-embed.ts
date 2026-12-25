/**
 * 03-embed.ts — Voyage query embeddings (voyage-context-4, 1024-dim)
 *
 * Turns questions into 1024-number vectors made by the same model as the
 * vectors stored in the library, which is what makes search by meaning work.
 * embedQueries() sends any number of questions in ONE call (each is its own
 * one-piece document).
 */

import { askTwice, TooSlowError } from "@/app/lib/search-v2/within";

const VOYAGE_URL = "https://api.voyageai.com/v1/contextualizedembeddings";
export const VOYAGE_CONTEXT_MODEL = "voyage-context-4";
const EXPECTED_DIMS = 1024;
/** A question is embedded in well under a second. Past the first limit ask once more, past the second go on without. */
const AGAIN_AFTER_MS = 1_200;
const TIMEOUT_MS = 4_000;

/** Why there is no vector: a short code for the log and the answer, never a message. */
export class EmbeddingError extends Error {
  constructor(readonly code: string) {
    super(`No embedding: ${code}`);
    this.name = "EmbeddingError";
  }
}

/** A broken connection, "too many requests" or a fault on their side may go better a second time. */
const worthAgain = (err: unknown): boolean =>
  err instanceof EmbeddingError && /^embedding_(unreachable|http_429|http_5\d\d)$/.test(err.code);

/**
 * Embeds many queries in a single Voyage call: one vector per input, in input
 * order. Throws an EmbeddingError when even one is missing, so a caller goes on
 * without the search by meaning and can say why.
 */
export async function embedQueries(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  // Pasted keys often carry a stray space or line end, which a header refuses.
  const key = (process.env.VOYAGE_API_KEY || "").trim();
  if (!key) throw new EmbeddingError("embedding_key_missing");

  try {
    return await askTwice((signal) => request(texts, key, signal), {
      againAfterMs: AGAIN_AFTER_MS,
      budgetMs: TIMEOUT_MS,
      worthAgain,
    });
  } catch (err) {
    throw err instanceof TooSlowError ? new EmbeddingError("embedding_too_slow") : err;
  }
}

async function request(texts: string[], key: string, signal: AbortSignal): Promise<number[][]> {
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
      signal,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "unknown";
    if (!signal.aborted) console.error(`Voyage embed request failed: ${name}`);
    throw new EmbeddingError(name === "TimeoutError" ? "embedding_too_slow" : "embedding_unreachable");
  }

  if (!res.ok) {
    console.error(`Voyage embed error ${res.status}: ${(await res.text().catch(() => "")).slice(0, 500)}`);
    throw new EmbeddingError(`embedding_http_${res.status}`);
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
      console.error(`Voyage gave ${values.length} numbers for input ${i}, not ${EXPECTED_DIMS}.`);
      throw new EmbeddingError("embedding_wrong_shape");
    }
    return values;
  });
}
