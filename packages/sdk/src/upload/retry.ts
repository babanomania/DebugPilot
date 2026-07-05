/**
 * Marks whether a failure is worth retrying. Network-level failures (ingest/minio
 * unreachable) and 5xx responses are transient; 4xx responses (bad project key,
 * bad payload) won't succeed on retry, so they short-circuit immediately.
 */
export class RetryableError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean
  ) {
    super(message);
  }
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
}

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 500;

/**
 * Bounded retry with full jitter (PLAN.md §7.2): each retry waits a random delay
 * in [0, baseDelayMs * 2^attempt) so concurrent clients don't retry in lockstep
 * against a recovering ingest service. Stops immediately on a non-retryable error.
 */
export async function retryWithJitter<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (err instanceof RetryableError && !err.retryable) {
        throw err;
      }
      if (attempt === maxAttempts - 1) break;
      const delay = Math.random() * baseDelayMs * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
