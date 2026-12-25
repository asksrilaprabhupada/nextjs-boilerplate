/** Waiting for another computer: a late answer is asked for once more, and never for longer than allowed. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askTwice, TooSlowError } from "@/app/lib/search-v2/within";

const options = { againAfterMs: 1000, budgetMs: 2500, worthAgain: (err: unknown) => (err as Error).message !== "refused" };
/** Each question takes its time from the list; a text is a failure. */
const provider = (...plan: [ms: number, result: string | Error][]) => {
  const stopped: boolean[] = [];
  const ask = vi.fn((signal: AbortSignal) => {
    const n = stopped.push(false) - 1;
    signal.addEventListener("abort", () => { stopped[n] = true; });
    const [ms, result] = plan[n];
    return new Promise<string>((resolve, reject) =>
      setTimeout(() => (result instanceof Error ? reject(result) : resolve(result)), ms));
  });
  return { ask, stopped };
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("askTwice", () => {
  it("asks once when the answer comes in time", async () => {
    const { ask } = provider([400, "quick"]);
    const answer = askTwice(ask, options);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await answer).toBe("quick");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("asks again beside a late answer, takes the first and stops the other", async () => {
    const { ask, stopped } = provider([9000, "late"], [500, "second"]);
    const answer = askTwice(ask, options);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await answer).toBe("second");
    expect(stopped[0]).toBe(true);
  });

  it("asks again at once after a fault, and not after a refusal", async () => {
    const fault = provider([100, new Error("fault")], [100, "second"]);
    const answer = askTwice(fault.ask, options);
    await vi.advanceTimersByTimeAsync(200);
    expect(await answer).toBe("second");

    const refusal = provider([100, new Error("refused")]);
    const refused = expect(askTwice(refusal.ask, options)).rejects.toThrow("refused");
    await vi.advanceTimersByTimeAsync(100);
    await refused;
    expect(refusal.ask).toHaveBeenCalledTimes(1);
  });

  it("waits for the second answer when the first fails later", async () => {
    const { ask } = provider([1200, new Error("fault")], [800, "second"]);
    const answer = askTwice(ask, options);
    await vi.advanceTimersByTimeAsync(1800);
    expect(await answer).toBe("second");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("never waits longer than allowed", async () => {
    const { ask, stopped } = provider([9000, "late"], [9000, "late"]);
    const slow = expect(askTwice(ask, options)).rejects.toBeInstanceOf(TooSlowError);
    await vi.advanceTimersByTimeAsync(2500);
    await slow;
    expect(stopped).toEqual([true, true]);
  });
});
