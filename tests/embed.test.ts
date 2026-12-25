/** The question's vector: what is asked of Voyage, and what a failure is called. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { embedQueries, EmbeddingError } from "@/app/lib/03-embed";

const VECTOR = Array.from({ length: 1024 }, (_, i) => (i + 1) / 1024);
const answer = (body: unknown, status = 200) =>
  vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));

const codeOf = (work: Promise<unknown>) =>
  work.then(() => "no error", (err) => (err instanceof EmbeddingError ? err.code : "another error"));

beforeEach(() => {
  vi.stubEnv("VOYAGE_API_KEY", " a-made-up-key\n");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("embedQueries", () => {
  it("asks for the library's own kind of vector and reads each one by its number", async () => {
    const second = VECTOR.map((n) => -n);
    const fetch = answer({
      data: [
        { index: 1, data: [{ embedding: second }] },
        { index: 0, data: [{ embedding: VECTOR }] },
      ],
    });
    vi.stubGlobal("fetch", fetch);
    expect(await embedQueries(["one", "two"])).toEqual([VECTOR, second]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.voyageai.com/v1/contextualizedembeddings");
    expect(JSON.parse(String(init.body))).toEqual({
      inputs: [["one"], ["two"]],
      model: "voyage-context-4",
      input_type: "query",
      output_dimension: 1024,
      output_dtype: "float",
    });
    // A pasted key may carry a space or a line end.
    expect(init.headers).toMatchObject({ Authorization: "Bearer a-made-up-key" });
  });

  it("names every kind of failure by a short code", async () => {
    vi.stubGlobal("fetch", answer({ detail: "Provided API key is invalid." }, 401));
    expect(await codeOf(embedQueries(["q"]))).toBe("embedding_http_401");

    vi.stubGlobal("fetch", answer({ data: [{ index: 0, data: [{ embedding: [1, 2] }] }] }));
    expect(await codeOf(embedQueries(["q"]))).toBe("embedding_wrong_shape");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect(await codeOf(embedQueries(["q"]))).toBe("embedding_unreachable");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("too late", "TimeoutError"); }));
    expect(await codeOf(embedQueries(["q"]))).toBe("embedding_too_slow");
  });

  it("does not ask without a key", async () => {
    vi.stubEnv("VOYAGE_API_KEY", " ");
    const fetch = answer({});
    vi.stubGlobal("fetch", fetch);
    expect(await codeOf(embedQueries(["q"]))).toBe("embedding_key_missing");
    expect(fetch).not.toHaveBeenCalled();
  });
});
