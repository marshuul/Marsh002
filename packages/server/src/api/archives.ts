import type { ApiRequest, ApiResponse } from "../http.js";
import { getDocumentStore, LOCAL_USER_ID } from "../runtime.js";
import { boundedBody, hasOnlyKeys, isRecord, validDocumentId } from "./_lib/apiProtection.js";
import { boundedJson } from "./_lib/conversationValidation.js";

const MAX_ARCHIVE_BYTES = 1024 * 1024;
const ITEM_KEYS = [
  "archive_event_id",
  "message_id",
  "conversation_id",
  "conversation_name",
  "user_id",
  "user_prompt_content",
  "user_prompt_timestamp",
  "ai_response_content",
  "ai_response_parts",
  "ai_response_timestamp",
  "is_archived",
  "archived_at_timestamp",
];
const collection = `users/${LOCAL_USER_ID}/archives`;

/** GET lists saved responses; POST {action:"save", item} or {action:"delete", messageId} changes them. */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const store = getDocumentStore();
  if (req.method === "POST") {
    if (!boundedBody(req, res, MAX_ARCHIVE_BYTES)) return;
    const body = req.body;
    if (
      isRecord(body) &&
      body.action === "save" &&
      hasOnlyKeys(body, ["action", "item"]) &&
      isRecord(body.item) &&
      hasOnlyKeys(body.item, ITEM_KEYS) &&
      validDocumentId(body.item.message_id) &&
      boundedJson(body.item)
    ) {
      await store.doc(`${collection}/${body.item.message_id}`).set(body.item);
    } else if (
      isRecord(body) &&
      body.action === "delete" &&
      hasOnlyKeys(body, ["action", "messageId"]) &&
      validDocumentId(body.messageId)
    ) {
      await store.doc(`${collection}/${body.messageId}`).delete();
    } else {
      res.status(400).json({ error: "Invalid archive request" });
      return;
    }
  } else if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  res.status(200).json({ items: (await store.list(collection)).map((item) => item.data()) });
}
