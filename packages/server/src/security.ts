import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export interface SecurityOptions {
  /** Extra Host header values to accept (e.g. a LAN name when self-hosting). */
  allowedHosts?: string[];
  /** Extra Origins allowed to make state-changing requests (e.g. the Vite dev server). */
  allowedOrigins?: string[];
}

/**
 * Blocks DNS-rebinding (unexpected Host headers) and cross-site writes
 * (unexpected Origin headers). A local server is a browser-reachable target,
 * so both checks are on by default.
 */
export function hostAndOriginGuard(options: SecurityOptions = {}): MiddlewareHandler {
  const hosts = new Set((options.allowedHosts ?? []).map((h) => h.toLowerCase()));
  const origins = new Set(options.allowedOrigins ?? []);
  return async (c, next) => {
    const host = c.req.header("host") ?? "";
    if (!LOCAL_HOST.test(host) && !hosts.has(host.toLowerCase())) {
      return c.json({ error: "Host not allowed" }, 403);
    }
    const method = c.req.method;
    if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
      const origin = c.req.header("origin");
      if (origin) {
        let originHost = "";
        try {
          originHost = new URL(origin).host;
        } catch {
          return c.json({ error: "Origin not allowed" }, 403);
        }
        if (originHost !== host && !origins.has(origin)) {
          return c.json({ error: "Origin not allowed" }, 403);
        }
      }
    }
    await next();
  };
}

/** Optional shared-secret auth for when the server is exposed beyond localhost. */
export function accessTokenGuard(token: string | undefined): MiddlewareHandler {
  return async (c, next) => {
    if (!token || c.req.path === "/api/v1/health" || !c.req.path.startsWith("/api/")) {
      return next();
    }
    const header = c.req.header("authorization") ?? "";
    const given = header.startsWith("Bearer ") ? header.slice(7) : "";
    const a = Buffer.from(given);
    const b = Buffer.from(token);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    await next();
  };
}

/** Fixed-window in-memory limiter. `limit` is read per request so settings changes apply live. */
export function rateLimiter(getLimit: () => number, windowMs = 60_000): MiddlewareHandler {
  let windowStart = Date.now();
  let count = 0;
  return async (c, next) => {
    const now = Date.now();
    if (now - windowStart >= windowMs) {
      windowStart = now;
      count = 0;
    }
    count += 1;
    if (count > getLimit()) {
      const retryAfter = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
      c.header("retry-after", String(retryAfter));
      return c.json({ error: "Rate limit exceeded" }, 429);
    }
    await next();
  };
}
