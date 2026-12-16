import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { zValidator } from "@hono/zod-validator";
import {
  type ChatStreamEvent,
  checkBudget,
  createConversationSchema,
  estimateCost,
  listConversationsQuerySchema,
  type Message,
  monthStart,
  type ProviderAdapter,
  ProviderError,
  sendMessageSchema,
  settingsSchema,
  type UsageSummary,
  updateConversationSchema,
} from "@marsh002/core";
import { createProvider } from "@marsh002/providers";
import { and, asc, desc, eq, gte, or, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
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
import { buildThread, type ThreadMessage, titleFromMessage, toProviderMessages } from "./threads";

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

  const chatLimiter = rateLimiter(() => settings.get().limits.requestsPerMinute);

  const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;

  function usageSummary(): UsageSummary {
    const total = db
      .select({
        inputTokens: sql<number>`coalesce(sum(${messages.inputTokens}), 0)`,
        outputTokens: sql<number>`coalesce(sum(${messages.outputTokens}), 0)`,
        messages: sql<number>`count(*)`,
      })
      .from(messages)
      .get();
    const perModel = db
      .select({
        model: messages.model,
        inputTokens: sql<number>`coalesce(sum(${messages.inputTokens}), 0)`,
        outputTokens: sql<number>`coalesce(sum(${messages.outputTokens}), 0)`,
      })
      .from(messages)
      .where(gte(messages.createdAt, monthStart(Date.now())))
      .groupBy(messages.model)
      .all();
    const { pricing, limits } = settings.get();
    let inputTokens = 0;
    let outputTokens = 0;
    let costUsd: number | null = null;
    for (const row of perModel) {
      inputTokens += row.inputTokens;
      outputTokens += row.outputTokens;
      const cost = estimateCost(row, row.model ? pricing[row.model] : undefined);
      if (cost !== null) costUsd = (costUsd ?? 0) + cost;
    }
    const budget = checkBudget(limits.monthlyTokenLimit, inputTokens + outputTokens, 0);
    return {
      allTime: {
        inputTokens: total?.inputTokens ?? 0,
        outputTokens: total?.outputTokens ?? 0,
        messages: total?.messages ?? 0,
      },
      month: { inputTokens, outputTokens, costUsd },
      limit: limits.monthlyTokenLimit,
      remaining: budget.remaining,
    };
  }

  const findConversation = (id: string) =>
    db.select().from(conversations).where(eq(conversations.id, id)).get();

  const loadMessages = (conversationId: string) =>
    db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.seq))
      .all();

  /** Streams a model reply for `thread` and stores it as a child of the thread's last message. */
  function streamReply(
    c: Context,
    opts: {
      conversationId: string;
      thread: ThreadMessage[];
      userRow?: typeof messages.$inferInsert;
    },
  ) {
    const { conversationId, thread, userRow } = opts;
    const parent = thread.at(-1);
    const current = settings.get();

    return streamSSE(c, async (stream) => {
      const send = (event: ChatStreamEvent) => stream.writeSSE({ data: JSON.stringify(event) });
      const abort = new AbortController();
      stream.onAbort(() => abort.abort());

      if (userRow) await send({ type: "user", message: userRow as Message });

      const month = usageSummary().month;
      const budget = checkBudget(
        current.limits.monthlyTokenLimit,
        month.inputTokens + month.outputTokens,
        current.provider.maxOutputTokens,
      );
      if (!budget.allowed) {
        await send({
          type: "error",
          message: "Your monthly token budget would be exceeded. Raise it in Settings to continue.",
        });
        return;
      }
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

      if (text && parent) {
        const assistantRow = {
          id: randomUUID(),
          conversationId,
          parentId: parent.id,
          role: "assistant" as const,
          content: text,
          model: current.provider.model,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          createdAt: Date.now(),
        };
        db.insert(messages).values(assistantRow).run();
        db.update(conversations)
          .set({ updatedAt: Date.now(), activeLeafId: assistantRow.id })
          .where(eq(conversations.id, conversationId))
          .run();
        if (!abort.signal.aborted) await send({ type: "done", message: assistantRow });
      }
    });
  }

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

    .get("/usage", (c) => c.json(usageSummary()))

    .get("/conversations", zValidator("query", listConversationsQuerySchema), (c) => {
      const q = c.req.valid("query").q;
      const where = q
        ? or(
            sql`${conversations.title} LIKE ${likePattern(q)} ESCAPE '\\'`,
            sql`EXISTS (SELECT 1 FROM ${messages} WHERE ${messages.conversationId} = ${conversations.id} AND ${messages.content} LIKE ${likePattern(q)} ESCAPE '\\')`,
          )
        : undefined;
      return c.json({
        conversations: db
          .select()
          .from(conversations)
          .where(where)
          .orderBy(desc(conversations.updatedAt))
          .all(),
      });
    })
    .post("/conversations", zValidator("json", createConversationSchema), (c) => {
      const now = Date.now();
      const row = {
        id: randomUUID(),
        title: c.req.valid("json").title ?? DEFAULT_TITLE,
        createdAt: now,
        updatedAt: now,
        activeLeafId: null,
      };
      db.insert(conversations).values(row).run();
      return c.json({ conversation: row }, 201);
    })
    .get("/conversations/:id", (c) => {
      const conversation = findConversation(c.req.param("id"));
      if (!conversation) return c.json({ error: "Not found" }, 404);
      const rows = loadMessages(conversation.id);
      return c.json({ conversation, messages: rows.map(({ seq: _seq, ...m }) => m) });
    })
    .patch("/conversations/:id", zValidator("json", updateConversationSchema), (c) => {
      const id = c.req.param("id");
      const input = c.req.valid("json");
      if (!findConversation(id)) return c.json({ error: "Not found" }, 404);
      const changes: { title?: string; activeLeafId?: string } = {};
      if (input.title !== undefined) changes.title = input.title;
      if (input.activeLeafId !== undefined) {
        const leaf = db
          .select({ id: messages.id })
          .from(messages)
          .where(and(eq(messages.id, input.activeLeafId), eq(messages.conversationId, id)))
          .get();
        if (!leaf) return c.json({ error: "Unknown message" }, 400);
        changes.activeLeafId = input.activeLeafId;
      }
      db.update(conversations).set(changes).where(eq(conversations.id, id)).run();
      return c.json({ ok: true });
    })
    .delete("/conversations/:id", (c) => {
      const result = db
        .delete(conversations)
        .where(eq(conversations.id, c.req.param("id")))
        .run();
      return result.changes ? c.json({ ok: true }) : c.json({ error: "Not found" }, 404);
    })

    // Send a message. `parentId` omitted continues the active branch; setting it to an
    // earlier message's parent creates an edited sibling (a new branch).
    .post(
      "/conversations/:id/messages",
      chatLimiter,
      zValidator("json", sendMessageSchema),
      (c) => {
        const conversationId = c.req.param("id");
        const conversation = findConversation(conversationId);
        if (!conversation) return c.json({ error: "Not found" }, 404);

        const input = c.req.valid("json");
        const all = loadMessages(conversationId);
        const parentId =
          input.parentId === undefined
            ? (conversation.activeLeafId ?? all.at(-1)?.id ?? null)
            : input.parentId;
        if (parentId !== null && !all.some((m) => m.id === parentId)) {
          return c.json({ error: "Unknown parent message" }, 400);
        }

        const userRow = {
          id: randomUUID(),
          conversationId,
          parentId,
          role: "user" as const,
          content: input.content,
          model: null,
          inputTokens: null,
          outputTokens: null,
          createdAt: Date.now(),
        };
        db.insert(messages).values(userRow).run();
        db.update(conversations)
          .set({
            activeLeafId: userRow.id,
            ...(all.length === 0 && conversation.title === DEFAULT_TITLE
              ? { title: titleFromMessage(input.content) }
              : {}),
          })
          .where(eq(conversations.id, conversationId))
          .run();

        return streamReply(c, {
          conversationId,
          thread: buildThread([...all, userRow], userRow.id),
          userRow,
        });
      },
    )

    // Regenerate an assistant reply as a new sibling branch.
    .post("/conversations/:id/messages/:messageId/regenerate", chatLimiter, (c) => {
      const conversationId = c.req.param("id");
      if (!findConversation(conversationId)) return c.json({ error: "Not found" }, 404);
      const all = loadMessages(conversationId);
      const target = all.find((m) => m.id === c.req.param("messageId"));
      if (target?.role !== "assistant" || !target.parentId) {
        return c.json({ error: "Only assistant replies can be regenerated" }, 400);
      }
      return streamReply(c, { conversationId, thread: buildThread(all, target.parentId) });
    });

  const app = new Hono()
    .use(
      secureHeaders({
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          // Vite inlines very small font files as data: URIs.
          fontSrc: ["'self'", "data:"],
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
