import { createHash, randomUUID } from "node:crypto";
import { getDocumentStore } from "../../runtime.js";

export interface RateWindow {
  limit: number;
  windowMs: number;
}
export interface ApiRatePolicy {
  windows: readonly RateWindow[];
  maximumConcurrent?: number;
}
export type RateLimitResult =
  | { allowed: true; retryAfterMs: 0; leaseToken: string | null }
  | { allowed: false; retryAfterMs: number; leaseToken: null };

// Longer than any handler runs, so a crashed request cannot hold its slot forever.
const LEASE_MS = 90_000;

function rateRef(key: string) {
  const id = createHash("sha256").update(key).digest("hex");
  return getDocumentStore().doc(`apiRateLimits/${id}`);
}

/** Exact sliding windows, committed atomically. Never fails open. */
export async function acquireApiRateLimit(
  key: string,
  policy: ApiRatePolicy,
): Promise<RateLimitResult> {
  if (
    !policy.windows.length ||
    policy.windows.some(
      ({ limit, windowMs }) =>
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 2_000 ||
        !Number.isSafeInteger(windowMs) ||
        windowMs < 1,
    ) ||
    (policy.maximumConcurrent !== undefined &&
      (!Number.isSafeInteger(policy.maximumConcurrent) || policy.maximumConcurrent < 1))
  ) {
    throw new Error("Invalid rate policy");
  }
  const db = getDocumentStore();
  const ref = rateRef(key);
  const leaseToken = policy.maximumConcurrent ? randomUUID() : null;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const previous = (snap.get("windows") ?? {}) as Record<string, number[]>;
    const windows: Record<string, number[]> = {};
    let retryAfterMs = 0;
    for (const { limit, windowMs } of policy.windows) {
      const recent = (previous[String(windowMs)] ?? []).filter((at) => at > now - windowMs);
      windows[String(windowMs)] = recent;
      if (recent.length >= limit) {
        retryAfterMs = Math.max(retryAfterMs, recent[recent.length - limit] + windowMs - now);
      }
    }
    const leases = Object.fromEntries(
      Object.entries((snap.get("leases") ?? {}) as Record<string, number>).filter(
        ([, until]) => until > now,
      ),
    );
    if (policy.maximumConcurrent && Object.keys(leases).length >= policy.maximumConcurrent) {
      retryAfterMs = Math.max(
        retryAfterMs,
        Math.min(1000, Math.min(...Object.values(leases)) - now),
      );
    }
    // Rejected traffic must not write or reset the window.
    if (retryAfterMs > 0) return { allowed: false, retryAfterMs, leaseToken: null };
    for (const recent of Object.values(windows)) recent.push(now);
    if (leaseToken) leases[leaseToken] = now + LEASE_MS;
    tx.set(ref, {
      windows,
      leases,
    });
    return { allowed: true, retryAfterMs: 0, leaseToken };
  });
}

export async function releaseApiRateLease(key: string, leaseToken: string): Promise<void> {
  const db = getDocumentStore();
  const ref = rateRef(key);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const leases = { ...((snap.get("leases") ?? {}) as Record<string, number>) };
    if (!Object.hasOwn(leases, leaseToken)) return;
    delete leases[leaseToken];
    tx.update(ref, { leases });
  });
}
