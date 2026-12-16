import type React from "react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  getArchives,
  isArchiveStale,
  removeArchive,
  saveArchives,
  upsertArchive,
} from "../lib/archiveLocal";
import {
  archiveToCloud,
  getArchivedIdsFromCloud,
  getArchivesFromCloud,
  unarchiveFromCloud,
} from "../services/agentArchive";
import type { ConversationMessage } from "../types/agent";
import type { ArchivedResponse } from "../types/archive";
import { useAuth } from "./AuthContext";

interface ToggleParams {
  message: ConversationMessage;
  userPromptContent: string;
  userPromptTimestamp: number;
  conversationId: string;
  conversationName: string;
}

interface ArchiveContextType {
  archivedIds: Set<string>;
  toggleArchive: (params: ToggleParams) => Promise<void>;
  archives: ArchivedResponse[];
  archivesLoading: boolean;
  loadArchives: () => Promise<void>;
}

const ArchiveContext = createContext<ArchiveContextType>({
  archivedIds: new Set(),
  toggleArchive: async () => {},
  archives: [],
  archivesLoading: false,
  loadArchives: async () => {},
});

export function useArchive(): ArchiveContextType {
  return useContext(ArchiveContext);
}

export function ArchiveProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set());
  const [archives, setArchives] = useState<ArchivedResponse[]>([]);
  const [archivesLoading, setArchivesLoading] = useState(false);

  // Tracks in-flight toggles to prevent double-clicks / race conditions.
  const processingRef = useRef<Set<string>>(new Set());

  // On mount: seed from IDB (instant), then reconcile with the server index (1 read).
  // The index doc stores only message IDs  -  cheap to fetch, guarantees cross-device accuracy.
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;

    (async () => {
      // 1  -  IDB (fast path, works offline)
      const local = await getArchives(uid);
      if (cancelled) return;
      if (local.length > 0) {
        setArchivedIds(new Set(local.map((a) => a.message_id)));
        setArchives(local);
      }

      // 2  -  server index (1 read, cross-device sync for button states)
      try {
        const cloudIds = await getArchivedIdsFromCloud();
        if (cancelled) return;
        setArchivedIds(new Set(cloudIds));
      } catch {
        // Offline or unauthenticated  -  IDB state is good enough
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [uid]);

  const toggleArchive = useCallback(
    async ({
      message,
      userPromptContent,
      userPromptTimestamp,
      conversationId,
      conversationName,
    }: ToggleParams) => {
      if (!uid) return;

      // Spam protection: ignore if this message is already being processed
      if (processingRef.current.has(message.id)) return;
      processingRef.current.add(message.id);

      const isCurrentlyArchived = archivedIds.has(message.id);

      try {
        if (!isCurrentlyArchived) {
          const item: ArchivedResponse = {
            archive_event_id: crypto.randomUUID(),
            message_id: message.id,
            conversation_id: conversationId,
            conversation_name: conversationName,
            user_id: uid,
            user_prompt_content: userPromptContent,
            user_prompt_timestamp: userPromptTimestamp,
            ai_response_content: message.content,
            ...(message.parts?.length ? { ai_response_parts: message.parts } : {}),
            ai_response_timestamp: message.timestamp,
            is_archived: true,
            archived_at_timestamp: Date.now(),
          };

          // Optimistic UI  -  instant
          setArchivedIds((prev) => new Set([...prev, message.id]));
          setArchives((prev) =>
            [item, ...prev].sort((a, b) => b.archived_at_timestamp - a.archived_at_timestamp),
          );

          // IDB first (offline-safe), then the server (cross-device)
          await upsertArchive(uid, item);
          archiveToCloud(item).catch((e) => console.warn("[Archive] cloud write failed:", e));
        } else {
          // Optimistic remove
          setArchivedIds((prev) => {
            const next = new Set(prev);
            next.delete(message.id);
            return next;
          });
          setArchives((prev) => prev.filter((a) => a.message_id !== message.id));

          await removeArchive(uid, message.id);
          unarchiveFromCloud(message.id).catch((e) =>
            console.warn("[Archive] cloud delete failed:", e),
          );
        }
      } finally {
        processingRef.current.delete(message.id);
      }
    },
    [uid, archivedIds],
  );

  /**
   * Called by the archives page on mount.
   * Serves from IDB instantly if fresh (< 5 min), otherwise fetches from the server.
   * This keeps cloud reads to the minimum while ensuring cross-device accuracy.
   */
  const loadArchives = useCallback(async () => {
    if (!uid) return;

    const local = await getArchives(uid);
    const stale = await isArchiveStale(uid);

    // Show local data immediately so the page doesn't blank-load
    if (local.length > 0) {
      setArchives(local);
      setArchivedIds(new Set(local.map((a) => a.message_id)));
    }

    if (!stale && local.length > 0) return; // cache is fresh  -  no cloud read needed

    setArchivesLoading(true);
    try {
      const remote = await getArchivesFromCloud();
      const sorted = remote.sort((a, b) => b.archived_at_timestamp - a.archived_at_timestamp);
      await saveArchives(uid, sorted); // also bumps the TTL timestamp
      setArchives(sorted);
      setArchivedIds(new Set(sorted.map((a) => a.message_id)));
    } catch (e) {
      console.warn("[Archive] cloud fetch failed:", e);
    } finally {
      setArchivesLoading(false);
    }
  }, [uid]);

  return (
    <ArchiveContext.Provider
      value={{ archivedIds, toggleArchive, archives, archivesLoading, loadArchives }}
    >
      {children}
    </ArchiveContext.Provider>
  );
}
