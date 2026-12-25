/**
 * 04-gemini.ts — One request to Google Gemini, answered as JSON
 *
 * Used by the search's one language-model step (search-v2/understand.ts). A
 * plain request instead of Google's own package: the package is several
 * megabytes, and reading it is what a visitor waited for whenever the website
 * had just woken up. A failed request throws an error with its HTTP `status`.
 */
import type { GenAiLike } from "@/app/lib/search-v2/understand";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiAnswer {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

/** The key travels in a header, never in the address, and is never logged. */
export function geminiClient(apiKey: string): GenAiLike {
  return {
    models: {
      async generateContent({ model, contents, config }) {
        const { abortSignal, ...generationConfig } = config;
        const response = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: contents }] }], generationConfig }),
          signal: abortSignal,
        });
        if (!response.ok) {
          throw Object.assign(new Error(`Gemini answered ${response.status}`), { status: response.status });
        }
        const body = (await response.json()) as GeminiAnswer;
        const parts = body.candidates?.[0]?.content?.parts ?? [];
        return {
          text: parts.filter((part) => !part.thought).map((part) => part.text ?? "").join(""),
          usageMetadata: body.usageMetadata,
        };
      },
    },
  };
}
