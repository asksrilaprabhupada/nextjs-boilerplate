/**
 * within.ts — Stops waiting for something that only helps.
 *
 * The work itself may run on and has its own, longer limit; the search goes on
 * without it.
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
