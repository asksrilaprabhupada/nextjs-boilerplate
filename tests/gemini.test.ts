/** The one request to Google: its exact shape, and what a refusal looks like. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiClient } from "@/app/lib/04-gemini";

afterEach(() => vi.unstubAllGlobals());

const request = (abortSignal = new AbortController().signal) => ({
  model: "gemini-3.1-flash-lite",
  contents: "the prompt",
  config: { abortSignal, temperature: 0, responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "MINIMAL" } },
});

describe("geminiClient", () => {
  it("sends what Google's own package sends, with the key in a header only", async () => {
    const fetch = vi.fn(async (_address: string, _init: RequestInit) => Response.json({
      candidates: [{ content: { parts: [{ text: "a thought", thought: true }, { text: '{"a":' }, { text: "1}" }] } }],
      usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 },
    }));
    vi.stubGlobal("fetch", fetch);
    const { signal } = new AbortController();
    const answer = await geminiClient("a-made-up-key").models.generateContent(request(signal));
    expect(answer).toEqual({ text: '{"a":1}', usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 } });

    const [address, init] = fetch.mock.calls[0];
    expect(address).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent");
    expect(init.headers).toEqual({ "Content-Type": "application/json", "x-goog-api-key": "a-made-up-key" });
    expect(init.signal).toBe(signal);
    expect(JSON.parse(String(init.body))).toEqual({
      contents: [{ role: "user", parts: [{ text: "the prompt" }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "MINIMAL" } },
    });
  });

  it("throws the HTTP status, so that a refused key is not tried twice", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(geminiClient("k").models.generateContent(request())).rejects.toMatchObject({ status: 403 });
  });
});
