import { getDocumentStore } from "../../runtime.js";
import type { WireImage } from "./types.js";

/** Pictures attached to messages, stored next to the chats and deleted together with them. */
export function saveImage(conversationId: string, image: WireImage): void {
  getDocumentStore()
    .sqlite.prepare(
      "INSERT INTO images (id, conversation_id, mime_type, data, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING",
    )
    .run(image.id, conversationId, image.mimeType, Buffer.from(image.data, "base64"), Date.now());
}

export function readImage(id: string): { mimeType: string; data: Buffer } | undefined {
  const row = getDocumentStore()
    .sqlite.prepare("SELECT mime_type, data FROM images WHERE id = ?")
    .get(id) as { mime_type: string; data: Buffer } | undefined;
  return row && { mimeType: row.mime_type, data: row.data };
}

export function deleteConversationImages(conversationId: string): void {
  getDocumentStore()
    .sqlite.prepare("DELETE FROM images WHERE conversation_id = ?")
    .run(conversationId);
}
