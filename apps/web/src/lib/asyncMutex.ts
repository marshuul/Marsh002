/**
 * A per-key async mutex for coordinating unsynchronized read-modify-write
 * cycles against a single shared IndexedDB record from multiple call sites.
 *
 * Two layers of protection:
 *  1. An in-memory promise chain, always active — serializes calls made
 *     within the SAME tab/JS context (the minimum needed, and the only
 *     protection available in browsers without the Web Locks API).
 *  2. `navigator.locks` (Web Locks API), used when available — additionally
 *     serializes calls made from DIFFERENT tabs of the same origin, so two
 *     tabs of the same account editing around the same time can't clobber
 *     each other's read-modify-write cycle either. Feature-detected; falls
 *     back to layer 1 alone where unsupported (older Safari) rather than
 *     erroring.
 */
export function createKeyedMutex(namePrefix: string) {
  const chains = new Map<string, Promise<unknown>>();

  return function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const guarded = (): Promise<T> =>
      typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request(`${namePrefix}:${key}`, () => fn())
        : fn();

    const prior = chains.get(key) ?? Promise.resolve();
    // Runs `guarded` only after whatever's ahead of it has SETTLED (success
    // or failure) — never skipped, and never allowed to run concurrently.
    const run = prior.then(guarded, guarded);
    // The chain itself must never become a rejected promise (a rejected
    // promise's `.then(fn)` — with no onRejected — skips fn entirely, which
    // would silently break serialization for every call queued after a
    // failure). Track a separate, always-resolving tail for that purpose;
    // `run` still carries the real result/error back to this call's caller.
    chains.set(
      key,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  };
}
