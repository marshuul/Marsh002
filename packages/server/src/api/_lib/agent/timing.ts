/** Long enough for a model that thinks for minutes; a person can always press Stop sooner. */
export const AGENT_PROVIDER_DEADLINE_MS = 10 * 60_000;
export const AGENT_CLEANUP_DEADLINE_MS = AGENT_PROVIDER_DEADLINE_MS + 10_000;
/** Outlives slow cleanup, so a running request is never mistaken for an abandoned one. */
export const AGENT_REQUEST_LEASE_MS = AGENT_CLEANUP_DEADLINE_MS + 30_000;
/** Reasoning models and cold local models can stay silent for a while before the next token. */
export const AGENT_STREAM_IDLE_TIMEOUT_MS = 2 * 60_000;

/** Abort awaiting work even when an upstream implementation ignores its signal. */
export function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    // Observe a late rejection from work that has already started.
    void work.catch(() => undefined);
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener("abort", abort);
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    void work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export function deadlineSignal(
  startedAt: number,
  durationMs: number,
): {
  signal: AbortSignal;
  dispose: () => void;
} {
  const controller = new AbortController();
  const remaining = startedAt + durationMs - Date.now();
  const abort = () =>
    controller.abort(new DOMException("Request deadline exceeded.", "TimeoutError"));
  if (remaining <= 0) abort();
  const timer = remaining > 0 ? setTimeout(abort, remaining) : undefined;
  return { signal: controller.signal, dispose: () => clearTimeout(timer) };
}
