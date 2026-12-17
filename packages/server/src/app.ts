import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { RESPONSE_ALREADY_SENT } from "@hono/node-server/utils/response";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import archives from "./api/archives.js";
import chat from "./api/chat.js";
import conversations from "./api/conversations.js";
import feedback from "./api/feedback.js";
import images from "./api/images.js";
import memories from "./api/memories.js";
import models from "./api/models.js";
import settings, { keyHandler } from "./api/settings.js";
import { type ApiHandler, runHandler } from "./http.js";
import { accessTokenGuard, hostAndOriginGuard, type SecurityOptions } from "./security.js";

export interface AppOptions {
  accessToken?: string | undefined;
  security?: SecurityOptions;
  /** Directory with the built web app; served when present. */
  webRoot?: string | undefined;
}

const MAX_BODY_BYTES = 12 * 1024 * 1024;

const ROUTES: Record<string, ApiHandler> = {
  "/api/chat": chat,
  "/api/conversations": conversations,
  "/api/images": images,
  "/api/memories": memories,
  "/api/models": models,
  "/api/archives": archives,
  "/api/feedback": feedback,
  "/api/settings": settings,
  "/api/settings/key": keyHandler,
};

export function createApp(options: AppOptions = {}) {
  const app = new Hono<{ Bindings: HttpBindings }>()
    .use(
      secureHeaders({
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          workerSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      }),
    )
    .use(hostAndOriginGuard(options.security))
    .use(accessTokenGuard(options.accessToken))
    .get("/api/health", (c) => c.json({ ok: true, name: "marsh002" }));

  for (const [path, handler] of Object.entries(ROUTES)) {
    app.all(
      path,
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) => c.json({ error: "Payload too large" }, 413),
      }),
      async (c) => {
        let body: unknown;
        if (c.req.method !== "GET" && c.req.method !== "HEAD") {
          // A page on another site can only send this type after a preflight, which the server never grants.
          if (!c.req.header("content-type")?.toLowerCase().startsWith("application/json"))
            return c.json({ error: "Expected application/json" }, 415);
          try {
            body = await c.req.json();
          } catch {
            return c.json({ error: "Invalid JSON body" }, 400);
          }
        }
        await runHandler(handler, c.env.incoming, c.env.outgoing, body, c.req.query());
        return RESPONSE_ALREADY_SENT;
      },
    );
  }
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  if (options.webRoot && existsSync(join(options.webRoot, "index.html"))) {
    // An absolute path: the desktop app can be started from any folder, or from another drive.
    const root = resolve(options.webRoot);
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ root, path: "index.html" }));
  }
  return app;
}
