import type { ApiRequest, ApiResponse } from "../http.js";
import { LOCAL_USER_ID } from "../runtime.js";
import { boundedBody, enforceApiRateLimit } from "./_lib/apiProtection.js";
import {
  appendConversation,
  appendConversationMeta,
  decodeHistoryCursor,
  fetchHistoryPage,
  HistoryPayloadTooLargeError,
} from "./_lib/conversationStore.js";
import { MAX_CONVERSATION_BYTES, validConversationBody } from "./_lib/conversationValidation.js";
import { releaseApiRateLease } from "./_lib/ratelimit.js";
import type { StoredMessage } from "./_lib/types.js";

/** GET pages through the stored history; POST saves one conversation or one metadata change. */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  const uid = LOCAL_USER_ID;

  let cursor: ReturnType<typeof decodeHistoryCursor> = null;
  if (req.method === "GET") {
    try {
      if (Object.keys(req.query).some((key) => key !== "cursor")) throw new Error("Invalid query");
      cursor = decodeHistoryCursor(req.query.cursor);
    } catch {
      res.status(400).json({ error: "Invalid history cursor" });
      return;
    }
  } else {
    if (!boundedBody(req, res, MAX_CONVERSATION_BYTES)) return;
    if (!validConversationBody(req.body)) {
      res.status(400).json({ error: "Invalid conversation payload" });
      return;
    }
  }

  const read = req.method === "GET";
  const key = `conversations:${read ? "history" : "write"}:${uid}`;
  let leaseToken: string | null = null;
  let responseStatus = 200;
  let responseBody: unknown;
  try {
    const permit = await enforceApiRateLimit(
      key,
      {
        windows: read
          ? [
              { limit: 300, windowMs: 60_000 },
              { limit: 2_000, windowMs: 3_600_000 },
            ]
          : [
              { limit: 240, windowMs: 60_000 },
              { limit: 2_000, windowMs: 3_600_000 },
            ],
        maximumConcurrent: 1,
      },
      res,
    );
    if (!permit) return;
    leaseToken = permit.leaseToken;
    if (read) {
      responseBody = await fetchHistoryPage(cursor);
    } else {
      // Validation above checks the full recursive message shape and all flags.
      const body = req.body as Record<string, unknown> & { conversationId: string };
      const updatedAt = Date.now();
      if (body.action === "save") {
        await appendConversation({
          conversationId: body.conversationId,
          title: (body.title as string | undefined) || "New Chat",
          messages: body.messages as StoredMessage[],
          updatedAt,
        });
        responseBody = { ok: true, updatedAt };
      } else {
        await appendConversationMeta({
          conversationId: body.conversationId,
          title: body.title as string | undefined,
          starred: body.starred as boolean | undefined,
          unread: body.unread as boolean | undefined,
          deleted: body.deleted as boolean | undefined,
          updatedAt,
        });
        responseBody = { ok: true };
      }
    }
  } catch (error) {
    console.error("[conversations] request failed:", error);
    responseStatus = error instanceof HistoryPayloadTooLargeError ? 413 : 503;
    responseBody = { error: "Unable to process conversation request" };
  } finally {
    if (leaseToken)
      await releaseApiRateLease(key, leaseToken).catch((error: unknown) => {
        console.error("[conversations] lease release failed:", error);
      });
  }
  // Release before responding so sequential sync pages do not collide with
  // the previous request's lock while its response is already on the wire.
  res.status(responseStatus).json(responseBody);
}
