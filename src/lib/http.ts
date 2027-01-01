export const API_TIMEOUT_MS = {
  aiChat: 100_000,
  aiMetadata: 12_000,
  mail: 10_000,
} as const;

export class RequestTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number, message?: string) {
    const secs = Math.max(1, Math.round(timeoutMs / 1000));
    super(message || `Request timed out after ${secs}s.`);
    this.name = 'RequestTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export function isTimeoutError(err: unknown): err is RequestTimeoutError {
  return (
    err instanceof RequestTimeoutError ||
    (err instanceof Error &&
      (err.name === 'AbortError' || err.name === 'TimeoutError'))
  );
}

/**
 * Run an async fetch/read operation under a strict AbortController timeout.
 * Covers both connection/TTFB and response body reading.
 */
export async function withRequestTimeout<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
  label = 'Request',
): Promise<T> {
  const controller = new AbortController();
  const secs = Math.max(1, Math.round(timeoutMs / 1000));
  const timer = setTimeout(() => {
    controller.abort(
      new RequestTimeoutError(timeoutMs, `${label} timed out after ${secs}s.`),
    );
  }, timeoutMs);

  try {
    return await run(controller.signal);
  } catch (err) {
    if (controller.signal.aborted || isTimeoutError(err)) {
      throw new RequestTimeoutError(
        timeoutMs,
        `${label} timed out after ${secs}s.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
