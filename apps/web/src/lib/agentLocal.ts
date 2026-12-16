import { isDefaultConversationTitle, normalizeConversationTitle } from "@marsh002/core";
import { del, delMany, get, keys, set, update } from "idb-keyval";
import type {
  Conversation,
  ConversationMessage,
  ConversationMeta,
  PastedContent,
} from "../types/agent";
import { getStorageRevision } from "./accountStorage";
import { createKeyedMutex } from "./asyncMutex";

/**
 * Offline-first local store for conversations, backed by IndexedDB via
 * idb-keyval (same approach as src/lib/timersLocal.ts).
 *
 * Keys are namespaced per user:
 *   agent_index_${uid}        -> ConversationMeta[]   (sidebar list)
 *   agent_conv_${uid}_${id}   -> Conversation         (full message thread)
 *
 * All chat reads/writes go through here so the UI stays at ~0ms latency; the
 * server (SQLite) is only a backup/sync target.
 */

const AGENT_UPDATED_EVENT = "agent-updated";

const indexKey = (uid: string) => `agent_index_${uid}`;
const convKey = (uid: string, id: string) => `agent_conv_${uid}_${id}`;
const draftsKey = (uid: string) => `agent_drafts_${uid}`;
const pastedDraftsKey = (uid: string) => `agent_pasted_drafts_${uid}`;
const imageDraftsKey = (uid: string) => `agent_image_drafts_${uid}`;
const pendingSyncKey = (uid: string) => `agent_pending_sync_${uid}`;

/** Special draft key for the composer shown on the empty-state (no conversation yet). */
export const NEW_CHAT_DRAFT_KEY = "__new__";

/**
 * localStorage key holding the id of the conversation to resume on the next
 * /agent mount. Written whenever a conversation is selected (see useAgent.ts),
 * so it also doubles as a "jump to this conversation" mechanism for pages
 * outside the chat itself (e.g. the Memory settings page's "Go to
 * conversation" button)  -  set it, then navigate to /agent.
 */
export const LAST_CONVERSATION_STORAGE_KEY = "agent_last_conversation_id";

function notify() {
  window.dispatchEvent(new Event(AGENT_UPDATED_EVENT));
}

export { AGENT_UPDATED_EVENT };

/** Returns the per-user conversation index, newest first. */
export async function getIndex(uid: string): Promise<ConversationMeta[]> {
  try {
    const data = await get<ConversationMeta[]>(indexKey(uid));
    return data || [];
  } catch (e) {
    console.error("Failed to read chat index from IDB", e);
    return [];
  }
}

async function saveIndex(uid: string, index: ConversationMeta[]): Promise<boolean> {
  try {
    await set(indexKey(uid), index);
    notify();
    return true;
  } catch (e) {
    console.error("Failed to save chat index to IDB", e);
    return false;
  }
}

/**
 * Guards every read-modify-write cycle against the shared `agent_index_${uid}`
 * record (see `createKeyedMutex`'s doc comment for the full mechanism  -
 * in-tab promise-chain serialization, plus cross-tab serialization via the
 * Web Locks API where available). Without this, two concurrent callers (e.g.
 * a streaming turn's periodic checkpoint save alongside a star/rename on a
 * different conversation, a background server merge racing a user's send,
 * or the same account open in two tabs at once) each read the SAME snapshot
 * of the index, compute their own update on top of it, and whichever write
 * lands last silently wins  -  wiping out the other caller's change entirely
 * (a brand-new conversation vanishing, or a conversation's `updatedAt`/
 * preview regressing to a stale value, which also throws off the sidebar's
 * date-group bucketing since that's keyed on `updatedAt`). Every function
 * that reads-then-writes the index (`saveConversation`, `patchMeta`,
 * `deleteConversation`, `mergeImport`) must run its critical section through
 * this. Read-only access (`getIndex`) intentionally does not go through the
 * lock  -  reading a slightly-stale-but-still-consistent snapshot is harmless.
 */
const withIndexLock = createKeyedMutex("agent-index");

export async function getConversation(uid: string, id: string): Promise<Conversation | null> {
  try {
    return (await get<Conversation>(convKey(uid, id))) || null;
  } catch (e) {
    console.error("Failed to read conversation from IDB", e);
    return null;
  }
}

function toPreview(messages: ConversationMessage[]): string {
  const last = messages[messages.length - 1];
  if (!last) return "";
  return last.content.replace(/\s+/g, " ").trim().slice(0, 80);
}

function toMeta(conv: Conversation): ConversationMeta {
  return {
    id: conv.id,
    title: conv.title,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    preview: toPreview(conv.messages),
    starred: conv.starred,
    unread: conv.unread,
  };
}

/** Writes a full conversation and updates its index entry (upsert, newest first). Returns false (instead of throwing) on failure, so callers can warn/retry. */
export async function saveConversation(uid: string, conv: Conversation): Promise<boolean> {
  return withIndexLock(uid, async () => {
    try {
      const existing = await getConversation(uid, conv.id);
      const snapshot =
        existing &&
        isDefaultConversationTitle(conv.title) &&
        !isDefaultConversationTitle(existing.title)
          ? { ...conv, title: existing.title }
          : conv;
      await set(convKey(uid, conv.id), snapshot);
      const index = await getIndex(uid);
      const without = index.filter((m) => m.id !== conv.id);
      const next = [toMeta(snapshot), ...without].sort((a, b) => b.updatedAt - a.updatedAt);
      return await saveIndex(uid, next);
    } catch (e) {
      console.error("Failed to save conversation to IDB", e);
      return false;
    }
  });
}

/**
 * Reconciles a conversation's `updatedAt` to the SERVER's authoritative
 * value once a cloud backup confirms (see services/agent.ts's
 * `saveConversation`  -  the server, not the client, now assigns this
 * timestamp, specifically so clock skew between devices can't scramble
 * cross-device "which edit is newer" comparisons in `mergeImport` below).
 *
 * Only applies if the local copy's `updatedAt` still matches
 * `expectedLocalUpdatedAt`  -  i.e. nothing newer has happened locally since
 * the save this confirmation is for. If a later turn/edit already bumped it
 * past that point, this is a no-op; that later save gets its own
 * confirmation (and its own reconciliation) once its own network round trip
 * completes. This prevents an in-flight confirmation for an OLDER save from
 * ever clobbering a NEWER local change.
 */
export async function reconcileServerTimestamp(
  uid: string,
  id: string,
  expectedLocalUpdatedAt: number,
  serverUpdatedAt: number,
): Promise<void> {
  return withIndexLock(uid, async () => {
    try {
      const conv = await get<Conversation>(convKey(uid, id));
      if (!conv || conv.updatedAt !== expectedLocalUpdatedAt) return;
      const updated: Conversation = { ...conv, updatedAt: serverUpdatedAt };
      await set(convKey(uid, id), updated);
      const index = await getIndex(uid);
      const nextIndex = index
        .map((m) => (m.id === id ? { ...m, updatedAt: serverUpdatedAt } : m))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      await saveIndex(uid, nextIndex);
    } catch (e) {
      console.error("Failed to reconcile server timestamp in IDB", e);
    }
  });
}

/**
 * Patches title/starred/unread directly onto a stored conversation and its
 * index entry  -  cheaper than saveConversation (skips the preview recompute)
 * and deliberately does NOT bump `updatedAt`, since none of these should
 * move a chat's position within its date group in the sidebar.
 */
async function patchMeta(
  uid: string,
  id: string,
  patch: Partial<Pick<Conversation, "title" | "starred" | "unread">>,
): Promise<Conversation | null> {
  return withIndexLock(uid, async () => {
    try {
      const conv = await getConversation(uid, id);
      if (!conv) return null;
      const updated: Conversation = { ...conv, ...patch };
      await set(convKey(uid, id), updated);
      const index = await getIndex(uid);
      const nextIndex = index.map((m) => (m.id === id ? { ...m, ...patch } : m));
      await saveIndex(uid, nextIndex);
      return updated;
    } catch (e) {
      console.error("Failed to patch chat conversation meta in IDB", e);
      return null;
    }
  });
}

export async function setStarred(
  uid: string,
  id: string,
  starred: boolean,
): Promise<Conversation | null> {
  return patchMeta(uid, id, { starred });
}

export async function setUnread(
  uid: string,
  id: string,
  unread: boolean,
): Promise<Conversation | null> {
  return patchMeta(uid, id, { unread });
}

/** Metadata-only, atomic title update preserves queued turns and manual renames. */
export async function setGeneratedConversationTitle(
  uid: string,
  id: string,
  proposed: string,
): Promise<{ conversation: Conversation; changed: boolean } | null> {
  const title = normalizeConversationTitle(proposed);
  if (!title || isDefaultConversationTitle(title)) return null;
  return withIndexLock(uid, async () => {
    const current = await getConversation(uid, id);
    if (!current) return null;
    if (!isDefaultConversationTitle(current.title))
      return { conversation: current, changed: false };
    const conversation = { ...current, title };
    await set(convKey(uid, id), conversation);
    const index = await getIndex(uid);
    await saveIndex(
      uid,
      index.map((entry) => (entry.id === id ? { ...entry, title } : entry)),
    );
    return { conversation, changed: true };
  });
}

export async function renameConversation(
  uid: string,
  id: string,
  title: string,
): Promise<Conversation | null> {
  return patchMeta(uid, id, { title });
}

export async function deleteConversation(uid: string, id: string): Promise<void> {
  return withIndexLock(uid, async () => {
    try {
      await del(convKey(uid, id));
      const index = await getIndex(uid);
      await saveIndex(
        uid,
        index.filter((m) => m.id !== id),
      );
    } catch (e) {
      console.error("Failed to delete conversation from IDB", e);
    }
  });
}

export interface MessageTiming {
  messageId: string;
  promptSentAt: number;
  responseReceivedAt: number;
}

const timingKey = (uid: string) => `agent_timings_${uid}`;

/** Appends a prompt-round-trip timing record to IndexedDB. Keeps the last 1000. */
export async function logMessageTiming(uid: string, timing: MessageTiming): Promise<void> {
  try {
    const existing = (await get<MessageTiming[]>(timingKey(uid))) ?? [];
    await set(timingKey(uid), [timing, ...existing].slice(0, 1000));
  } catch (e) {
    console.warn("[chat] failed to log message timing:", e);
  }
}

/**
 * Merges server conversations into local storage (the cross-device sync path).
 *
 * For each incoming conversation we keep whichever version is newer
 * (by updatedAt  -  content activity only, never bumped by star/rename/unread)
 * and preserve local-only conversations. An explicit `deleted` signal (see
 * services/agent.ts's fetchHistory) removes the conversation locally instead,
 * regardless of its content timestamp  -  this is how a delete on one device
 * propagates to another. Metadata (title/starred/unread) is reconciled from
 * the server's copy even when content isn't newer, since a star/rename/
 * unread toggle elsewhere doesn't bump the content timestamp either. Returns
 * true if any local data changed. Runs on every mount so a device that
 * already has chats still receives conversations created/changed elsewhere.
 */
/** Total character count across a conversation's messages  -  a cheap signal for "how much content did we actually get", used to spot truncated payloads. */
function totalContentLength(conv: Conversation): number {
  return conv.messages.reduce(
    (n, m) => n + m.content.length + JSON.stringify(m.parts ?? []).length,
    0,
  );
}

/**
 * True when `incoming` looks like a truncated/partial snapshot of `local`
 * (fewer messages, or meaningfully less total content) rather than a
 * genuinely newer conversation that just happens to be shorter (e.g. after
 * an edit). Threshold is deliberately generous (80%) to avoid false
 * positives on legitimate shorter edits while still catching a snapshot
 * that lost content wholesale.
 */
function looksTruncated(incoming: Conversation, local: Conversation): boolean {
  if (local.messages.length === 0) return false;
  if (incoming.messages.length < local.messages.length) return true;
  const localLen = totalContentLength(local);
  if (localLen === 0) return false;
  return totalContentLength(incoming) < localLen * 0.8;
}

export async function mergeImport(
  uid: string,
  incoming: Array<Conversation & { deleted?: boolean }>,
): Promise<boolean> {
  return withIndexLock(uid, async () => {
    try {
      const index = await getIndex(uid);
      const metaById = new Map(index.map((m) => [m.id, m]));
      let changed = false;

      // Reconciles just title/starred/unread onto the existing local record  -
      // never touches messages or bumps updatedAt. Used both when the
      // incoming content genuinely isn't newer, and by the empty-payload guard
      // below.
      const reconcileMetaOnly = async (conv: Conversation, existing: ConversationMeta) => {
        const metaChanged =
          existing.title !== conv.title ||
          !!existing.starred !== !!conv.starred ||
          !!existing.unread !== !!conv.unread;
        if (!metaChanged) return;
        const full = await get<Conversation>(convKey(uid, conv.id));
        if (!full) return;
        const patched: Conversation = {
          ...full,
          title: conv.title,
          starred: conv.starred,
          unread: conv.unread,
        };
        await set(convKey(uid, conv.id), patched);
        metaById.set(conv.id, toMeta(patched));
        changed = true;
      };

      for (const conv of incoming) {
        if (conv.deleted) {
          if (metaById.has(conv.id)) {
            await del(convKey(uid, conv.id));
            metaById.delete(conv.id);
            changed = true;
          }
          continue;
        }

        const existing = metaById.get(conv.id);
        const contentIsNewer = !existing || conv.updatedAt > existing.updatedAt;

        // Guard against data loss: a metadata-only server row (star/rename/
        // unread appended before this conversation's content ever finished
        // syncing) carries no real `updatedAt` to report, so the server falls
        // back to "now"  -  which looks newer than everything. Also guards
        // against a genuinely truncated snapshot (e.g. a save that failed
        // partway, or one written before a past persistence bug was fixed)  -
        // never let a payload that's shorter than what's already local
        // replace it; treat it as a metadata-only update instead.
        if (contentIsNewer && existing) {
          const local = await get<Conversation>(convKey(uid, conv.id));
          if (
            local &&
            local.messages.length > 0 &&
            (conv.messages.length === 0 || looksTruncated(conv, local))
          ) {
            await reconcileMetaOnly(conv, existing);
            continue;
          }
        }

        if (contentIsNewer) {
          // The server's copy already carries its latest known content AND
          // latest known metadata (title/starred/unread)  -  a full replace here
          // can never regress metadata, so no separate reconciliation needed.
          await set(convKey(uid, conv.id), conv);
          metaById.set(conv.id, toMeta(conv));
          changed = true;
          continue;
        }

        // Content isn't newer, but title/starred/unread may still have changed
        // elsewhere more recently than this local copy knows.
        await reconcileMetaOnly(conv, existing);
      }

      if (changed) {
        const next = [...metaById.values()].sort((a, b) => b.updatedAt - a.updatedAt);
        await saveIndex(uid, next);
      }
      return changed;
    } catch (e) {
      console.error("Failed to merge conversations into IDB", e);
      return false;
    }
  });
}

/**
 * Per-conversation composer drafts, namespaced per user. Stored as a single
 * map (`agent_drafts_${uid}`) keyed by conversation id  -  or `NEW_CHAT_DRAFT_KEY`
 * for the empty-state composer  -  so switching conversations restores whatever
 * the user was mid-typing. Empty drafts are deleted, not stored, so the map
 * never grows unbounded.
 */
export async function getDraft(uid: string, key: string): Promise<string> {
  try {
    const drafts = (await get<Record<string, string>>(draftsKey(uid))) || {};
    return drafts[key] || "";
  } catch (e) {
    console.error("Failed to read chat draft from IDB", e);
    return "";
  }
}

/** Returns false (instead of throwing) on failure, so callers can warn the user their draft may not survive a refresh. */
export async function saveDraft(
  uid: string,
  key: string,
  text: string,
  revision = getStorageRevision(uid),
): Promise<boolean> {
  try {
    if (revision !== getStorageRevision(uid)) return true;
    await update<Record<string, string>>(draftsKey(uid), (saved) => {
      if (revision !== getStorageRevision(uid)) return saved ?? {};
      const drafts = saved ?? {};
      if (text) drafts[key] = text;
      else delete drafts[key];
      return drafts;
    });
    return true;
  } catch (e) {
    console.error("Failed to save chat draft to IDB", e);
    return false;
  }
}

/**
 * Pending pasted-content blocks sitting in a composer's tray, not yet sent  -
 * same namespacing/lifecycle as the text draft above (per conversation id or
 * NEW_CHAT_DRAFT_KEY), so a refresh/crash/close restores them exactly like
 * the typed text does. Cleared the moment the tray empties out, whether from
 * sending or from removing every block by hand.
 */
export async function getPastedDraft(uid: string, key: string): Promise<PastedContent[]> {
  try {
    const drafts = (await get<Record<string, PastedContent[]>>(pastedDraftsKey(uid))) || {};
    return drafts[key] || [];
  } catch (e) {
    console.error("Failed to read chat pasted draft from IDB", e);
    return [];
  }
}

/** Returns false (instead of throwing) on failure, so callers can warn the user their pasted content may not survive a refresh. */
export async function savePastedDraft(
  uid: string,
  key: string,
  items: PastedContent[],
  revision = getStorageRevision(uid),
): Promise<boolean> {
  try {
    if (revision !== getStorageRevision(uid)) return true;
    await update<Record<string, PastedContent[]>>(pastedDraftsKey(uid), (saved) => {
      if (revision !== getStorageRevision(uid)) return saved ?? {};
      const drafts = saved ?? {};
      if (items.length > 0) drafts[key] = items;
      else delete drafts[key];
      return drafts;
    });
    return true;
  } catch (e) {
    console.error("Failed to save chat pasted draft to IDB", e);
    return false;
  }
}

/** Images attached in the composer but not sent yet, kept the same way as pasted content. */
export async function getImageDraft<T>(uid: string, key: string): Promise<T[]> {
  try {
    return (await get<Record<string, T[]>>(imageDraftsKey(uid)))?.[key] ?? [];
  } catch (e) {
    console.error("Failed to read chat image draft from IDB", e);
    return [];
  }
}

export async function saveImageDraft<T>(
  uid: string,
  key: string,
  items: T[],
  revision = getStorageRevision(uid),
): Promise<boolean> {
  try {
    if (revision !== getStorageRevision(uid)) return true;
    await update<Record<string, T[]>>(imageDraftsKey(uid), (saved) => {
      const drafts = saved ?? {};
      if (items.length > 0) drafts[key] = items;
      else delete drafts[key];
      return drafts;
    });
    return true;
  } catch (e) {
    console.error("Failed to save chat image draft to IDB", e);
    return false;
  }
}

/** One conversation still owing a retry of its server backup. */
export interface PendingSync {
  conversationId: string;
  /** The `updatedAt` of the snapshot that failed to sync  -  informational only; the drain always re-reads the current conversation from IDB rather than trusting this is still the latest. */
  updatedAt: number;
}

/**
 * Durable record of conversations whose server backup failed even after
 * `services/agent.ts`'s own bounded retry gave up  -  so a later mount can
 * pick the sync back up instead of the failure being silently forgotten.
 * Deliberately stores only ids, not message bodies: the full conversation is
 * already safely in IndexedDB (that's `saveConversation`'s job), so this
 * queue only needs to remember *which* ones still owe a cloud sync.
 */
export async function getPendingSync(uid: string): Promise<PendingSync[]> {
  try {
    return (await get<PendingSync[]>(pendingSyncKey(uid))) || [];
  } catch (e) {
    console.error("Failed to read chat pending-sync queue from IDB", e);
    return [];
  }
}

/** Enqueues a conversation for retry, deduping by id and keeping whichever entry is newer. */
export async function addPendingSync(
  uid: string,
  conversationId: string,
  updatedAt: number,
): Promise<void> {
  await withIndexLock(uid, async () => {
    try {
      const list = await getPendingSync(uid);
      const without = list.filter((p) => p.conversationId !== conversationId);
      const previous = list.find((entry) => entry.conversationId === conversationId);
      await set(pendingSyncKey(uid), [
        ...without,
        { conversationId, updatedAt: Math.max(updatedAt, previous?.updatedAt ?? 0) },
      ]);
    } catch (e) {
      console.error("Failed to enqueue chat pending sync in IDB", e);
    }
  });
}

/** Removes a conversation from the retry queue  -  call once its cloud sync actually succeeds. */
export async function removePendingSync(
  uid: string,
  conversationId: string,
  throughUpdatedAt = Infinity,
): Promise<void> {
  await withIndexLock(uid, async () => {
    try {
      const list = await getPendingSync(uid);
      const without = list.filter(
        (p) => p.conversationId !== conversationId || p.updatedAt > throughUpdatedAt,
      );
      if (without.length !== list.length) await set(pendingSyncKey(uid), without);
    } catch (e) {
      console.error("Failed to clear chat pending sync in IDB", e);
    }
  });
}

// ── IndexedDB: chat search kind filters ───────────────────────────────────

const searchFiltersKey = (uid: string) => `agent_search_filters_${uid}`;

/** Returns null when nothing's been saved yet, so callers can fall back to "all enabled" without guessing a default set here. */
export async function getChatSearchFilters(uid: string): Promise<string[] | null> {
  try {
    const val = await get<string[]>(searchFiltersKey(uid));
    return Array.isArray(val) && val.length > 0 ? val : null;
  } catch (e) {
    console.error("Failed to read chat search filters from IDB", e);
    return null;
  }
}

export async function setChatSearchFilters(uid: string, kinds: string[]): Promise<void> {
  try {
    await set(searchFiltersKey(uid), kinds);
  } catch (e) {
    console.error("Failed to save chat search filters to IDB", e);
  }
}

/**
 * Wipes every locally cached chat record for `uid` from IndexedDB  -  the
 * conversation index, every individual conversation, drafts, pasted drafts,
 * the search filter prefs, and the pending-sync queue. Reserved for explicit
 * cache deletion. Sign-out preserves account-scoped drafts and history. The
 * IDB store here (via idb-keyval) is shared with unrelated features like
 * timers, so this deliberately deletes only this user's `agent_*` keys
 * instead of clearing the whole store.
 */
export async function clearAllLocal(uid: string): Promise<void> {
  try {
    const fixedKeys = new Set([
      indexKey(uid),
      draftsKey(uid),
      pastedDraftsKey(uid),
      imageDraftsKey(uid),
      pendingSyncKey(uid),
      searchFiltersKey(uid),
    ]);
    const convPrefix = `agent_conv_${uid}_`;
    const allKeys = await keys();
    const toDelete = allKeys.filter(
      (k) => typeof k === "string" && (fixedKeys.has(k) || k.startsWith(convPrefix)),
    );
    if (toDelete.length) await delMany(toDelete);
    notify();
  } catch (e) {
    console.error("Failed to clear chat local cache from IDB", e);
  }
}
