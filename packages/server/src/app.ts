import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { zValidator } from "@hono/zod-validator";
import {
  type ChatStreamEvent,
  createConversationSchema,
  type ProviderAdapter,
  ProviderError,
  renameConversationSchema,
  sendMessageSchema,
  settingsSchema,
} from "@marsh002/core";
import { createProvider } from "@marsh002/providers";
import { asc, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import type { Db } from "./db/client";
import { conversations, messages } from "./db/schema";
import {
  accessTokenGuard,
  hostAndOriginGuard,
  rateLimiter,
  type SecurityOptions,
} from "./security";
import type { SecretStore, SettingsStore } from "./storage";
import { buildThread, titleFromMessage, toProviderMessages } from "./threads";

export interface AppDeps {
  db: Db;
  settings: SettingsStore;
  secrets: SecretStore;
  accessToken?: string | undefined;
  security?: SecurityOptions;
  /** Directory with the built web app; served when present. */
  webRoot?: string | undefined;
  /** Override provider construction (tests). */
  providerFactory?: (opts: {
    kind: ReturnType<SettingsStore["get"]>["provider"]["kind"];
    apiKey?: string | undefined;
    baseUrl?: string | undefined;
  }) => ProviderAdapter;
}

const DEFAULT_TITLE = "New chat";

export function createApp(deps: AppDeps) {
  const { db, settings, secrets } = deps;
  const makeProvider = deps.providerFactory ?? createProvider;

  const api = new Hono()
    .get("/health", (c) => c.json({ ok: true, name: "marsh002" }))

    .get("/settings", (c) =>
      c.json({ settings: settings.get(), apiKeyConfigured: Boolean(secrets.getApiKey()) }),
    )
    .put("/settings", zValidator("json", settingsSchema), (c) =>
      c.json({ settings: settings.set(c.req.valid("json")) }),
    )
    .put(
      "/settings/api-key",
      zValidator("json", z.object({ apiKey: z.string().min(1).max(500) })),
      (c) => {
        secrets.setApiKey(c.req.valid("json").apiKey);
        return c.json({ apiKeyConfigured: true });
      },
    )
    .delete("/settings/api-key", (c) => {
      secrets.setApiKey(null);
      return c.json({ apiKeyConfigured: Boolean(secrets.getApiKey()) });
    })

    .get("/usage", (c) => {
      const row = db
        .select({
          inputTokens: sql<number>`coalesce(sum(${messages.inputTokens}), 0)`,
          outputTokens: sql<number>`coalesce(sum(${messages.outputTokens}), 0)`,
          messages: sql<number>`count(*)`,
        })
        .from(messages)
        .get();
      return c.json({
        inputTokens: row?.inputTokens ?? 0,
        outputTokens: row?.outputTokens ?? 0,
        messages: row?.messages ?? 0,
      });
    })

    .get("/conversations", (c) =>
      c.json({
        conversations: db.select().from(conversations).orderBy(desc(conversations.updatedAt)).all(),
      }),
    )
    .post("/conversations", zValidator("json", createConversationSchema), (c) => {
      const now = Date.now();
      const row = {
        id: randomUUID(),
        title: c.req.valid("json").title ?? DEFAULT_TITLE,
        createdAt: now,
        updatedAt: now,
      };
      db.insert(conversations).values(row).run();
      return c.json({ conversation: row }, 201);
    })
    .get("/conversations/:id", (c) => {
      const conversation = db
        .select()
        .from(conversations)
        .where(eq(conversations.id, c.req.param("id")))
        .get();
      if (!conversation) return c.json({ error: "Not found" }, 404);
      const rows = db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversation.id))
        .orderBy(asc(messages.seq))
        .all();
      return c.json({ conversation, messages: rows.map(({ seq: _seq, ...m }) => m) });
    })
    .patch("/conversations/:id", zValidator("json", renameConversationSchema), (c) => {
      const result = db
        .update(conversations)
        .set({ title: c.req.valid("json").title })
        .where(eq(conversations.id, c.req.param("id")))
        .run();
      return result.changes ? c.json({ ok: true }) : c.json({ error: "Not found" }, 404);
    })
    .delete("/conversations/:id", (c) => {
      const result = db
        .delete(conversations)
        .where(eq(conversations.id, c.req.param("id")))
        .run();
      return result.changes ? c.json({ ok: true }) : c.json({ error: "Not found" }, 404);
    })

    .post(
      "/conversations/:id/messages",
      rateLimiter(() => settings.get().limits.requestsPerMinute),
      zValidator("json", sendMessageSchema),
      (c) => {
        const conversationId = c.req.param("id");
        const conversation = db
          .select()
          .from(conversations)
          .where(eq(conversations.id, conversationId))
          .get();
        if (!conversation) return c.json({ error: "Not found" }, 404);

        const input = c.req.valid("json");
        const all = db
          .select()
          .from(messages)
          .where(eq(messages.conversationId, conversationId))
          .orderBy(asc(messages.seq))
          .all();
        const parentId = input.parentId === undefined ? (all.at(-1)?.id ?? null) : input.parentId;
        if (parentId !== null && !all.some((m) => m.id === parentId)) {
          return c.json({ error: "Unknown parent message" }, 400);
        }

        const now = Date.now();
        const userRow = {
          id: randomUUID(),
          conversationId,
          parentId,
          role: "user" as const,
          content: input.content,
          model: null,
          inputTokens: null,
          outputTokens: null,
          createdAt: now,
        };
        db.insert(messages).values(userRow).run();
        if (all.length === 0 && conversation.title === DEFAULT_TITLE) {
          db.update(conversations)
            .set({ title: titleFromMessage(input.content) })
            .where(eq(conversations.id, conversationId))
            .run();
        }

        const current = settings.get();
        const thread = buildThread([...all, userRow], userRow.id);

        return streamSSE(c, async (stream) => {
          const send = (event: ChatStreamEvent) => stream.writeSSE({ data: JSON.stringify(event) });
          const abort = new AbortController();
          stream.onAbort(() => abort.abort());

          await send({ type: "user", message: userRow });
          let text = "";
          let usage = { inputTokens: 0, outputTokens: 0 };
          try {
            const provider = makeProvider({
              kind: current.provider.kind,
              apiKey: secrets.getApiKey(),
              baseUrl: current.provider.baseUrl,
            });
            const events = provider.stream(
              {
                model: current.provider.model,
                maxOutputTokens: current.provider.maxOutputTokens,
                messages: toProviderMessages(current.assistant.systemPrompt, thread),
              },
              abort.signal,
            );
            for await (const event of events) {
              if (event.type === "text") {
                text += event.delta;
                await send({ type: "text", delta: event.delta });
              } else if (event.type === "usage") {
                usage = event.usage;
              }
            }
          } catch (err) {
            if (!abort.signal.aborted) {
              const message =
                err instanceof ProviderError
                  ? `The provider returned an error${err.status ? ` (HTTP ${err.status})` : ""}.`
                  : err instanceof Error && err.message.includes("API key")
                    ? "No API key is configured for this provider."
                    : "Something went wrong while generating a reply.";
              await send({ type: "error", message });
            }
          }

          if (text) {
            const assistantRow = {
              id: randomUUID(),
              conversationId,
              parentId: userRow.id,
              role: "assistant" as const,
              content: text,
              model: current.provider.model,
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              createdAt: Date.now(),
            };
            db.insert(messages).values(assistantRow).run();
            db.update(conversations)
              .set({ updatedAt: Date.now() })
              .where(eq(conversations.id, conversationId))
              .run();
            if (!abort.signal.aborted) await send({ type: "done", message: assistantRow });
          }
        });
      },
    );

  const app = new Hono()
    .use(
      secureHeaders({
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      }),
    )
    .use(hostAndOriginGuard(deps.security))
    .use(accessTokenGuard(deps.accessToken))
    .route("/api/v1", api);

  if (deps.webRoot && existsSync(join(deps.webRoot, "index.html"))) {
    const root = relative(process.cwd(), deps.webRoot) || ".";
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ root, path: "index.html" }));
  }

  return app;
}

export type AppType = ReturnType<typeof createApp>;
