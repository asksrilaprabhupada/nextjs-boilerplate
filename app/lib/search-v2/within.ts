/**
 * within.ts — How long the search waits for another computer.
 *
 * `within` stops waiting for something that only helps. The work itself may run
 * on and has its own, longer limit; the search goes on without it.
 *
 * `askTwice` is for providers that usually answer in a few hundred milliseconds
 * and now and then in several seconds. When an answer is late, or was lost, the
 * same question goes out once more beside it, and the first good answer wins.
 */
export class TooSlowError extends Error {
  constructor(ms: number) {
    super(`No answer within ${ms} ms`);
    this.name = "TooSlowError";
  }
}

export function within<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new TooSlowError(ms)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export interface AskTwiceOptions {
  /** No answer after this long: ask again, beside the first. */
  againAfterMs: number;
  /** Everything together may take this long; then it throws a TooSlowError. */
  budgetMs: number;
  /** Whether a failed question may go better a second time. A refused key does not. */
  worthAgain: (err: unknown) => boolean;
}

/** At most two questions. When both fail, the last error is thrown. */
export function askTwice<T>(
  ask: (signal: AbortSignal) => Promise<T>,
  { againAfterMs, budgetMs, worthAgain }: AskTwiceOptions,
): Promise<T> {
  const stop = new AbortController();
  return new Promise<T>((resolve, reject) => {
    let asked = 0;
    let running = 0;
    const settle = (finish: () => void): void => {
      clearTimeout(again);
      clearTimeout(limit);
      finish();
      stop.abort();
    };
    const send = (): void => {
      asked += 1;
      running += 1;
      ask(stop.signal).then(
        (answer) => settle(() => resolve(answer)),
        (err: unknown) => {
          running -= 1;
          if (stop.signal.aborted) return;
          if (asked < 2 && worthAgain(err)) send();
          else if (running === 0) settle(() => reject(err));
        },
      );
    };
    const again = setTimeout(() => { if (asked < 2) send(); }, againAfterMs);
    const limit = setTimeout(() => settle(() => reject(new TooSlowError(budgetMs))), budgetMs);
    send();
  });
}
