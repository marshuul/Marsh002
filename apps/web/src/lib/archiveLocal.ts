import { get, set } from "idb-keyval";
import type { ArchivedResponse } from "../types/archive";
import { createKeyedMutex } from "./asyncMutex";

export const ARCHIVE_UPDATED_EVENT = "archive-updated";

// 5-minute TTL  -  archives page re-fetches from the server if stale.
const FETCH_TTL_MS = 5 * 60 * 1000;

const archiveKey = (uid: string) => `agent_archive_index_${uid}`;
const fetchedKey = (uid: string) => `agent_archive_fetched_${uid}`;

function notify() {
  window.dispatchEvent(new Event(ARCHIVE_UPDATED_EVENT));
}

/**
 * Guards read-modify-write cycles against the shared `agent_archive_index_${uid}`
 * record  -  same race `agentLocal.ts`'s `withIndexLock` guards against (see its
 * doc comment): `saveArchives`' cloud-reconciliation overwrite can otherwise
 * land in the middle of an in-flight `upsertArchive`/`removeArchive` and
 * silently drop that toggle.
 */
const withArchiveLock = createKeyedMutex("agent-archive-index");

export async function getArchives(uid: string): Promise<ArchivedResponse[]> {
  try {
    return (await get<ArchivedResponse[]>(archiveKey(uid))) ?? [];
  } catch {
    return [];
  }
}

export async function saveArchives(uid: string, items: ArchivedResponse[]): Promise<void> {
  return withArchiveLock(uid, async () => {
    try {
      await set(archiveKey(uid), items);
      await set(fetchedKey(uid), Date.now());
      notify();
    } catch {
      /* non-fatal */
    }
  });
}

export async function upsertArchive(uid: string, item: ArchivedResponse): Promise<void> {
  return withArchiveLock(uid, async () => {
    try {
      const current = await getArchives(uid);
      const without = current.filter((a) => a.message_id !== item.message_id);
      const next = [item, ...without].sort(
        (a, b) => b.archived_at_timestamp - a.archived_at_timestamp,
      );
      await set(archiveKey(uid), next);
      notify();
    } catch {
      /* non-fatal */
    }
  });
}

export async function removeArchive(uid: string, messageId: string): Promise<void> {
  return withArchiveLock(uid, async () => {
    try {
      const current = await getArchives(uid);
      await set(
        archiveKey(uid),
        current.filter((a) => a.message_id !== messageId),
      );
      notify();
    } catch {
      /* non-fatal */
    }
  });
}

/** True if the local cache is older than FETCH_TTL_MS or has never been populated. */
export async function isArchiveStale(uid: string): Promise<boolean> {
  try {
    const last = (await get<number>(fetchedKey(uid))) ?? 0;
    return Date.now() - last > FETCH_TTL_MS;
  } catch {
    return true;
  }
}
