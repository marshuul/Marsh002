import type { ApiRequest, ApiResponse } from "../../http.js";
import { type ApiRatePolicy, acquireApiRateLimit } from "./ratelimit.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

export function validDocumentId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

/** A tighter per-endpoint limit than the one the server applies to every request. */
export function boundedBody(req: ApiRequest, res: ApiResponse, maximumBytes: number): boolean {
  const length = req.headers["content-length"];
  if (typeof length === "string" && Number(length) > maximumBytes) {
    res.status(413).json({ error: "Payload too large" });
    return false;
  }
  try {
    if (Buffer.byteLength(JSON.stringify(req.body ?? null), "utf8") > maximumBytes) {
      res.status(413).json({ error: "Payload too large" });
      return false;
    }
  } catch {
    res.status(400).json({ error: "Invalid request body" });
    return false;
  }
  return true;
}

export async function enforceApiRateLimit(
  key: string,
  policy: ApiRatePolicy,
  res: ApiResponse,
): Promise<{ leaseToken: string | null } | null> {
  const result = await acquireApiRateLimit(key, policy);
  if (result.allowed) return { leaseToken: result.leaseToken };
  res.setHeader("Retry-After", String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
  res.status(429).json({ error: "rate-limited", retryAfterMs: result.retryAfterMs });
  return null;
}
