import { randomUUID } from "node:crypto";
import { getDocumentStore } from "../../../runtime.js";
import { AGENT_REQUEST_LEASE_MS } from "./timing.js";
import type { RateLimitPolicy } from "./types.js";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const TOKEN_SCALE = 1_000;

interface RateDocument {
  minute_tokens: number;
  hour_tokens: number;
  last_refill_at: number;
  leases: Record<string, number>;
  lease_tokens?: Record<string, string>;
}

export type RateLimitResult =
  | { allowed: true; leaseExpiresAt: number; leaseToken: string | null }
  | { allowed: false; retryAfterMs: number; reason: "rate" | "concurrency" };

function refill(current: number, capacity: number, elapsedMs: number, windowMs: number): number {
  const replenished = Math.floor((elapsedMs * capacity * TOKEN_SCALE) / windowMs);
  return Math.min(capacity * TOKEN_SCALE, current + replenished);
}

export async function acquireAgentRateLease(params: {
  uid: string;
  requestId: string;
  policy: RateLimitPolicy;
}): Promise<RateLimitResult> {
  const db = getDocumentStore();
  const ref = db.doc(`users/${params.uid}/agentRateLimits/chat`);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const now = Date.now();
    const current = (snapshot.data() ?? {}) as Partial<RateDocument>;
    const leases = Object.fromEntries(
      Object.entries(current.leases ?? {}).filter(([, expiresAt]) => expiresAt > now),
    );
    const leaseTokens = Object.fromEntries(
      Object.entries(current.lease_tokens ?? {}).filter(([requestId]) => requestId in leases),
    );
    if (leases[params.requestId]) {
      return {
        allowed: true,
        leaseExpiresAt: leases[params.requestId],
        leaseToken: null,
      };
    }
    if (Object.keys(leases).length >= params.policy.maximumRunningRequests) {
      return {
        allowed: false,
        retryAfterMs: Math.max(250, Math.min(...Object.values(leases)) - now),
        reason: "concurrency",
      };
    }
    const elapsed = Math.max(0, now - (current.last_refill_at ?? now));
    const minuteTokens = refill(
      current.minute_tokens ?? params.policy.requestsPerMinute * TOKEN_SCALE,
      params.policy.requestsPerMinute,
      elapsed,
      MINUTE_MS,
    );
    const hourTokens = refill(
      current.hour_tokens ?? params.policy.requestsPerHour * TOKEN_SCALE,
      params.policy.requestsPerHour,
      elapsed,
      HOUR_MS,
    );
    if (minuteTokens < TOKEN_SCALE || hourTokens < TOKEN_SCALE) {
      const minuteWait =
        minuteTokens < TOKEN_SCALE
          ? Math.ceil(
              ((TOKEN_SCALE - minuteTokens) * MINUTE_MS) /
                (params.policy.requestsPerMinute * TOKEN_SCALE),
            )
          : 0;
      const hourWait =
        hourTokens < TOKEN_SCALE
          ? Math.ceil(
              ((TOKEN_SCALE - hourTokens) * HOUR_MS) /
                (params.policy.requestsPerHour * TOKEN_SCALE),
            )
          : 0;
      transaction.set(ref, {
        minute_tokens: minuteTokens,
        hour_tokens: hourTokens,
        last_refill_at: now,
        leases,
        lease_tokens: leaseTokens,
      });
      return {
        allowed: false,
        retryAfterMs: Math.max(250, minuteWait, hourWait),
        reason: "rate",
      };
    }
    const leaseExpiresAt = now + AGENT_REQUEST_LEASE_MS;
    const leaseToken = randomUUID();
    leases[params.requestId] = leaseExpiresAt;
    leaseTokens[params.requestId] = leaseToken;
    transaction.set(ref, {
      minute_tokens: minuteTokens - TOKEN_SCALE,
      hour_tokens: hourTokens - TOKEN_SCALE,
      last_refill_at: now,
      leases,
      lease_tokens: leaseTokens,
    });
    return { allowed: true, leaseExpiresAt, leaseToken };
  });
}

export async function releaseAgentRateLease(
  uid: string,
  requestId: string,
  leaseToken: string,
): Promise<void> {
  const db = getDocumentStore();
  const ref = db.doc(`users/${uid}/agentRateLimits/chat`);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return;
    const data = snapshot.data() as unknown as RateDocument;
    if (!data.leases?.[requestId]) return;
    if (data.lease_tokens?.[requestId] !== leaseToken) return;
    const leases = { ...data.leases };
    const leaseTokens = { ...(data.lease_tokens ?? {}) };
    delete leases[requestId];
    delete leaseTokens[requestId];
    transaction.update(ref, { leases, lease_tokens: leaseTokens });
  });
}
