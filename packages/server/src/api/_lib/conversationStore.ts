import { getDocumentStore } from "../../runtime.js";
import { validDocumentId } from "./apiProtection.js";
import {
  MAX_CONVERSATION_BYTES,
  MAX_HISTORY_RESPONSE_BYTES,
  validStoredMessages,
} from "./conversationValidation.js";
import { deleteConversationImages } from "./imageStore.js";
import type { ConversationMetaPatch, ConversationRecord, StoredMessage } from "./types.js";

/**
 * Conversations on disk. The browser's own database is what the UI reads; this is the durable copy
 * that a fresh browser, the desktop app or the search tool loads from.
 */
interface HistoryRow {
  conversation_id: string;
  title: string;
  messages_json: string | null;
  updated_at: number;
  starred: number;
  unread: number;
  deleted: number;
}

export interface HistoryCursor {
  updatedAt: number;
  conversationId: string;
}
export interface HistoryPage {
  conversations: ConversationRecord[];
  nextCursor: string | null;
}
export class HistoryPayloadTooLargeError extends Error {}
const HISTORY_PAGE_SIZE = 25;
const RECALL_HISTORY_SIZE = 200;

export async function appendConversation(conversation: ConversationRecord): Promise<void> {
  getDocumentStore()
    .sqlite.prepare(
      `INSERT INTO conversation_history (conversation_id, title, messages_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (conversation_id) DO UPDATE SET title = excluded.title, messages_json = excluded.messages_json, updated_at = excluded.updated_at`,
    )
    .run(
      conversation.conversationId,
      conversation.title,
      JSON.stringify(conversation.messages),
      conversation.updatedAt,
    );
}

/** Star, rename, unread and delete never re-send a conversation's messages, nor change its place in the list. */
export async function appendConversationMeta(
  meta: ConversationMetaPatch & { updatedAt: number },
): Promise<void> {
  const flag = (value: boolean | undefined) => (value === undefined ? null : Number(value));
  getDocumentStore()
    .sqlite.prepare(
      `INSERT INTO conversation_history (conversation_id, title, updated_at, starred, unread, deleted)
       VALUES (@id, COALESCE(@title, ''), @updatedAt, COALESCE(@starred, 0), COALESCE(@unread, 0), COALESCE(@deleted, 0))
       ON CONFLICT (conversation_id) DO UPDATE SET
         title = COALESCE(@title, title), starred = COALESCE(@starred, starred),
         unread = COALESCE(@unread, unread), deleted = COALESCE(@deleted, deleted),
         messages_json = CASE WHEN COALESCE(@deleted, deleted) = 1 THEN NULL ELSE messages_json END`,
    )
    .run({
      id: meta.conversationId,
      title: meta.title ?? null,
      updatedAt: meta.updatedAt,
      starred: flag(meta.starred),
      unread: flag(meta.unread),
      deleted: flag(meta.deleted),
    });
  if (meta.deleted) deleteConversationImages(meta.conversationId);
}

export function decodeHistoryCursor(value: unknown): HistoryCursor | null {
  if (value === undefined) return null;
  if (typeof value !== "string" || value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value))
    throw new Error("Invalid history cursor");
  const cursor = JSON.parse(
    Buffer.from(value, "base64url").toString("utf8"),
  ) as Partial<HistoryCursor> | null;
  if (!cursor || !validDocumentId(cursor.conversationId) || !Number.isSafeInteger(cursor.updatedAt))
    throw new Error("Invalid history cursor");
  return { updatedAt: cursor.updatedAt as number, conversationId: cursor.conversationId };
}

function cursorForRow(row: HistoryRow): string {
  return Buffer.from(
    JSON.stringify({ updatedAt: row.updated_at, conversationId: row.conversation_id }),
  ).toString("base64url");
}

/** Rejects damaged history instead of returning a truncated copy. */
function parseStoredMessages(json: string): StoredMessage[] {
  const parsed: unknown = JSON.parse(json);
  if (!validStoredMessages(parsed))
    throw new HistoryPayloadTooLargeError("Invalid stored message payload");
  return parsed;
}

function readHistoryPage(cursor: HistoryCursor | null, pageSize: number): HistoryPage {
  const rows = getDocumentStore()
    .sqlite.prepare(
      `SELECT * FROM conversation_history
       WHERE @updatedAt IS NULL OR updated_at < @updatedAt OR (updated_at = @updatedAt AND conversation_id < @conversationId)
       ORDER BY updated_at DESC, conversation_id DESC LIMIT @limit`,
    )
    .all({
      updatedAt: cursor?.updatedAt ?? null,
      conversationId: cursor?.conversationId ?? "",
      limit: pageSize + 1,
    }) as HistoryRow[];

  const conversations: ConversationRecord[] = [];
  let bytes = 1024;
  let last: HistoryRow | undefined;
  for (const row of rows.slice(0, pageSize)) {
    const size = Buffer.byteLength(row.messages_json ?? "") + Buffer.byteLength(row.title) + 512;
    if (size > MAX_CONVERSATION_BYTES * 2)
      throw new HistoryPayloadTooLargeError("Stored conversation exceeds history limits");
    if (conversations.length && bytes + size > MAX_HISTORY_RESPONSE_BYTES) break;
    conversations.push({
      conversationId: row.conversation_id,
      title: row.title,
      messages: row.messages_json ? parseStoredMessages(row.messages_json) : [],
      updatedAt: row.updated_at,
      starred: row.starred === 1,
      unread: row.unread === 1,
      deleted: row.deleted === 1,
    });
    bytes += size;
    last = row;
  }
  return {
    conversations,
    nextCursor: last && rows.length > conversations.length ? cursorForRow(last) : null,
  };
}

export async function fetchHistoryPage(cursor: HistoryCursor | null = null): Promise<HistoryPage> {
  return readHistoryPage(cursor, HISTORY_PAGE_SIZE);
}

/** The newest conversations, for the search_chat_history tool. */
export async function fetchHistory(): Promise<ConversationRecord[]> {
  return readHistoryPage(null, RECALL_HISTORY_SIZE).conversations;
}
