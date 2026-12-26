/**
 * ask-model.ts — One request to a small language model, its JSON checked.
 *
 * Used by the two language-model steps of the search: understand.ts (spelling and
 * tags) and split.ts (several questions in one message). Neither writes a word a
 * visitor reads. What comes back is checked against a schema; everything that can
 * go wrong becomes a ModelError with a short fixed code.
 */
import type { z } from "zod";
import { geminiClient } from "@/app/lib/04-gemini";

export type ModelFailure =
  | "provider_error"
  | "empty_body"
  | "invalid_json"
  | "schema_rejected";

/** The client these steps ask (app/lib/04-gemini.ts), and what a test puts in its place. */
export interface GenAiLike {
  models: {
    generateContent(request: {
      model: string;
      contents: string;
      config: { abortSignal: AbortSignal } & Record<string, unknown>;
    }): Promise<{
      text?: string;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    }>;
  };
}

export interface ModelUsage { attempts: number; promptTokens: number; outputTokens: number }

export class ModelError extends Error {
  constructor(readonly kind: ModelFailure, readonly retryable = false) {
    super(kind);
  }
}

export const worthAgain = (err: unknown): boolean => err instanceof ModelError && err.retryable;

/** Null when no key is set. */
export function modelClient(): GenAiLike | null {
  // Pasted keys often carry a stray space or line end, which a header refuses.
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  return key ? geminiClient(key) : null;
}

function statusOf(err: unknown): number | null {
  const status = err && typeof err === "object" ? (err as { status?: unknown }).status : null;
  return typeof status === "number" ? status : null;
}

/** @throws ModelError */
export async function askModel<T>(
  client: GenAiLike,
  { model, prompt, schema, answer, maxOutputTokens }: {
    model: string;
    prompt: string;
    /** The shape the model is told to keep to. */
    schema: object;
    /** The check of what it really sent. */
    answer: z.ZodType<T>;
    maxOutputTokens: number;
  },
  abortSignal: AbortSignal,
  usage?: ModelUsage,
): Promise<T> {
  if (usage) usage.attempts += 1;
  let text: string;
  try {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        abortSignal,
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        temperature: 0,
        // Gemini 3 has thinking levels; an older model gets no thinking budget.
        thinkingConfig: model.startsWith("gemini-2") ? { thinkingBudget: 0 } : { thinkingLevel: "MINIMAL" },
        maxOutputTokens,
      },
    });
    if (usage) {
      usage.promptTokens += response?.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens += response?.usageMetadata?.candidatesTokenCount ?? 0;
    }
    text = response?.text ?? "";
  } catch (err) {
    const status = statusOf(err);
    // Worth a second try: a broken connection, "too many requests", or a fault
    // on their side. A refused key or a bad request would only fail again.
    throw new ModelError("provider_error", status === null || status === 429 || status >= 500);
  }

  if (!text.trim()) throw new ModelError("empty_body", true);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ModelError("invalid_json", true);
  }
  const parsed = answer.safeParse(body);
  if (!parsed.success) throw new ModelError("schema_rejected", true);
  return parsed.data;
}
