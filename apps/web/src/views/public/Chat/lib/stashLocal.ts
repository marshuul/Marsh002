import type { PastedContent } from "../../../../types/agent";

/**
 * Per-conversation composer stash (Ctrl+S), namespaced per user and kept in
 * localStorage rather than IndexedDB  -  unlike drafts, a stash is a single
 * deliberate save the user expects to survive a full browser restart
 * instantly and synchronously, with no IDB round trip needed to read it back.
 * Stored as one map (`agent_stash_${uid}`) keyed by conversation id (or
 * NEW_CHAT_DRAFT_KEY), same lifecycle idea as getDraft/saveDraft in agentLocal.
 */

const stashKey = (uid: string) => `agent_stash_${uid}`;

type StashMap = Record<string, PastedContent>;

function readMap(uid: string): StashMap {
  try {
    const raw = localStorage.getItem(stashKey(uid));
    return raw ? (JSON.parse(raw) as StashMap) : {};
  } catch (e) {
    console.error("Failed to read chat stash from localStorage", e);
    return {};
  }
}

function writeMap(uid: string, map: StashMap): boolean {
  try {
    localStorage.setItem(stashKey(uid), JSON.stringify(map));
    return true;
  } catch (e) {
    console.error("Failed to save chat stash to localStorage", e);
    return false;
  }
}

export function getStash(uid: string, key: string): PastedContent | null {
  return readMap(uid)[key] ?? null;
}

/** Returns false (instead of throwing) on failure, so callers can warn the user their stash may not survive a refresh. */
export function saveStash(uid: string, key: string, item: PastedContent): boolean {
  const map = readMap(uid);
  map[key] = item;
  return writeMap(uid, map);
}

export function clearStash(uid: string, key: string): boolean {
  const map = readMap(uid);
  if (!(key in map)) return true;
  delete map[key];
  return writeMap(uid, map);
}
