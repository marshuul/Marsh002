/** Saved memories: a small, capped set of facts the user explicitly asked to keep. */

import { randomUUID } from "node:crypto";
import { getDocumentStore } from "../../runtime.js";
import { extractKeywords } from "./skills/keywordScore.js";

export interface StoredMemory {
  id: string;
  text: string;
  keywords: string[];
  createdAt: number;
  sourceConversationId?: string;
  operationId?: string;
}

export const MEMORY_CAP = 20;
export const MEMORY_TEXT_MAX_CHARS = 300;

function memoriesRef(uid: string) {
  return getDocumentStore().doc(`memories/${uid}`);
}

export async function getMemoriesDoc(uid: string): Promise<StoredMemory[]> {
  const snap = await memoriesRef(uid).get();
  return (snap.get("items") as StoredMemory[]) || [];
}

/**
 * Atomically appends one memory. At cap, drops the OLDEST entry (by createdAt) before
 * appending rather than rejecting the save  -  the feature should never
 * silently fail from the user's perspective; the tradeoff is an older
 * memory quietly aging out, the same behavior a human's own memory has.
 * `rawText` is truncated to MEMORY_TEXT_MAX_CHARS here regardless of what the
 * model produced  -  never trust a skill's JSON output for a hard limit.
 */
export async function saveMemory(
  uid: string,
  rawText: string,
  sourceConversationId: string | undefined,
  cap: number,
  operationId?: string,
): Promise<StoredMemory> {
  const db = getDocumentStore();
  const ref = memoriesRef(uid);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    let items: StoredMemory[] = (snap.get("items") as StoredMemory[]) || [];
    if (operationId) {
      const existing = items.find((item) => item.operationId === operationId);
      if (existing) return existing;
    }
    if (items.length >= cap) {
      // Drop the single oldest entry to make room  -  never reject the save.
      items = [...items].sort((a, b) => a.createdAt - b.createdAt).slice(1);
    }

    const text = rawText.trim().slice(0, MEMORY_TEXT_MAX_CHARS);
    const memory: StoredMemory = {
      id: randomUUID(),
      text,
      keywords: extractKeywords(text),
      createdAt: Date.now(),
      ...(sourceConversationId ? { sourceConversationId } : {}),
      ...(operationId ? { operationId } : {}),
    };

    tx.set(ref, { items: [...items, memory] }, { merge: true });
    return memory;
  });
}

/** Transactional deletion preserves concurrent saves and other deletions. */
export async function deleteMemory(uid: string, memoryId: string): Promise<boolean> {
  const db = getDocumentStore();
  const ref = memoriesRef(uid);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const items: StoredMemory[] = (snap.get("items") as StoredMemory[]) || [];
    const next = items.filter((m) => m.id !== memoryId);
    if (next.length === items.length) return false;
    tx.set(ref, { items: next }, { merge: true });
    return true;
  });
}
