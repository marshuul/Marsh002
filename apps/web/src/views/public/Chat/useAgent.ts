import type { AgentResponsePart } from "@marsh002/core";
import {
  fallbackConversationTitle,
  isDefaultConversationTitle,
  normalizeConversationTitle,
} from "@marsh002/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import { useAuth } from "../../../contexts/AuthContext";
import { useAccountStorage } from "../../../hooks/useAccountStorage";
import {
  AGENT_UPDATED_EVENT,
  addPendingSync,
  deleteConversation,
  getConversation,
  getIndex,
  getPendingSync,
  LAST_CONVERSATION_STORAGE_KEY,
  logMessageTiming,
  mergeImport,
  reconcileServerTimestamp,
  removePendingSync,
  renameConversation,
  saveConversation,
  setGeneratedConversationTitle,
  setStarred,
  setUnread,
} from "../../../lib/agentLocal";
import { agentNavigationState } from "../../../lib/agentNavigationState";
import { useTranslation } from "../../../lib/i18n";
import { rememberImage, saveImage } from "../../../lib/images";
import { computeMemoryContext } from "../../../lib/memoryContext";
import * as agentApi from "../../../services/agent";
import { ChatRequestError } from "../../../services/agent";
import {
  notifyMemoriesChanged,
  type StoredMemory,
  subscribeMemories,
} from "../../../services/memories";
import type {
  Conversation,
  ConversationMessage,
  ConversationMeta,
  ImageAttachmentMeta,
  ModelChoice,
  PastedContent,
  PromptBranch,
  ResponseVariant,
} from "../../../types/agent";
import type { PendingImage } from "./lib/imageAttachment";

const uuid = () => crypto.randomUUID();
const LAST_CONV_KEY = LAST_CONVERSATION_STORAGE_KEY;
/** How long the outgoing response visibly fades before Regenerate clears it  -  matches the 200ms transitions already used in ChatMessage's action bar. */
const REGENERATE_FADE_MS = 200;
/** Max prompts a user can stack up while the assistant is still answering an earlier one. */
export const MAX_QUEUED_MESSAGES = 5;
/** Minimum gap between periodic in-stream IndexedDB checkpoint saves  -  frequent enough that a crash/refresh mid-stream loses at most a fraction of a second of text, not per-token so it doesn't hammer IndexedDB. */
const INCREMENTAL_SAVE_THROTTLE_MS = 750;

export interface SendOptions {
  /** "default" follows the server configuration; a provider id picks that provider explicitly. */
  modelId?: ModelChoice;
  /** Whether to enable live web search, always authorized server-side. */
  webSearch?: boolean;
  /** Large pasted blocks attached alongside (or instead of) the typed text. */
  pastedContents?: PastedContent[];
  /** Compressed images attached alongside (or instead of) the typed text  -  up to MAX_IMAGES_PER_MESSAGE. */
  images?: PendingImage[];
}

/** Caches each image's data URL client-side (never persisted) and returns the metadata-only records to attach to the message. */
function attachImages(images: PendingImage[] | undefined): ImageAttachmentMeta[] | undefined {
  if (!images || images.length === 0) return undefined;
  for (const img of images) rememberImage(img.id, img.dataUrl);
  return images.map(({ id, name, size, mimeType, sourceFileName, sourceFileId }) => ({
    id,
    name,
    size,
    mimeType,
    ...(sourceFileName ? { sourceFileName } : {}),
    ...(sourceFileId ? { sourceFileId } : {}),
  }));
}

/** The skill fields to persist for a finished assistant reply, taken from its tool artifacts. */
function resolveSkillFields(
  artifacts: agentApi.AgentArtifact[] = [],
  parts?: AgentResponsePart[],
): {
  skillId?: string;
  skillData?: unknown;
  skillArtifactId?: string;
  parts?: AgentResponsePart[];
} {
  const nativeArtifact = artifacts.find((item) => item.skillId === "options") ?? artifacts[0];
  if (nativeArtifact) {
    return {
      skillId: nativeArtifact.skillId,
      skillData: nativeArtifact.data,
      skillArtifactId: nativeArtifact.id,
      parts,
    };
  }
  return parts?.length ? { parts } : {};
}

export interface UseAgent {
  index: ConversationMeta[];
  /** True until this account's local conversation index has been read. */
  isChatIndexLoading: boolean;
  activeId: string | null;
  activeConversation: Conversation | null;
  streaming: boolean;
  /** True while the active send is using the assistant with web search enabled. */
  searchingWeb: boolean;
  /** Id of the assistant message currently being regenerated (null when none). */
  regeneratingMessageId: string | null;
  /** "fading" for the brief window before the old response is cleared, "streaming" once the new one is being generated. */
  regeneratingPhase: "fading" | "streaming" | null;
  error: string | null;
  /** True while the "spending limit reached" notice should be shown. */
  budgetModalOpen: boolean;
  closeBudgetModal: () => void;
  language: string;
  generatingTitleForId: string | null;
  /** Epoch ms until which sending is per-minute rate-limited (null when clear). Drives the inline countdown. */
  rateLimitedUntil: number | null;
  /** True while the user is currently composing/viewing in Temporary Chat mode  -  nothing is persisted. */
  isTemporary: boolean;
  /** The in-memory Temporary Chat conversation, kept alive (until refresh) even after navigating away. */
  temporaryConversation: Conversation | null;
  /** Number of prompts currently sitting in the queue, waiting for an in-flight response to finish. */
  queuedCount: number;
  startTemporaryChat: () => void;
  endTemporaryChat: () => void;
  newChat: () => void;
  selectConversation: (id: string) => Promise<void>;
  /** Authoritative check straight against local storage  -  true iff the conversation still exists. */
  conversationExists: (id: string) => Promise<boolean>;
  /** Sends immediately if idle, otherwise appends to the thread as a queued bubble and waits its turn (up to `MAX_QUEUED_MESSAGES`). */
  send: (text: string, options?: SendOptions) => void;
  /** Cancels a not-yet-dispatched queued message  -  no-ops if it's already being answered. */
  removeQueuedMessage: (messageId: string) => void;
  /** Regenerates the assistant message `messageId`, keeping the old response navigable as a variant. */
  regenerate: (messageId: string, options?: SendOptions) => void;
  /** Switches which regenerated variant of `messageId` is currently displayed. */
  selectVariant: (messageId: string, index: number) => void;
  /** Edits user message `messageId`, keeping the old prompt+response navigable as a branch. */
  editMessage: (messageId: string, newText: string, options?: SendOptions) => void;
  /** Switches which prompt branch of `messageId` (and its response) is currently displayed. */
  selectPromptBranch: (messageId: string, index: number) => void;
  abort: () => void;
  /** Re-sends the trailing user message that never got a reply (see dispatchTurn's generic-failure path)  -  same bubble, no duplicate. No-ops if nothing is trailing unanswered or a turn is already in flight. */
  retryLastMessage: (options?: Pick<SendOptions, "modelId" | "webSearch">) => void;
  /** Deletes locally and appends a lightweight `deleted:true` tombstone (no message content) so it never resurrects on another device. */
  remove: (id: string) => void;
  /** Toggles star, instant locally, then a tiny metadata-only cloud append (no message content). */
  toggleStar: (id: string) => void;
  /** Sets unread, instant locally, then a tiny metadata-only cloud append. Cleared automatically by `selectConversation`. */
  markUnread: (id: string, unread: boolean) => void;
  /** Renames, instant locally, then a tiny metadata-only cloud append (no message content). */
  rename: (id: string, title: string) => void;
}

export function useAgent(): UseAgent {
  const { t, i18n } = useTranslation();
  const { user, userProfile, loading: authLoading } = useAuth();
  const accountLocalStorage = useAccountStorage();
  const uid = user?.uid ?? null;
  const language = userProfile?.language || i18n.language || "en";

  const [index, setIndex] = useState<ConversationMeta[]>([]);
  const [isChatIndexLoading, setIsChatIndexLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [regeneratingMessageId, setRegeneratingMessageId] = useState<string | null>(null);
  const [regeneratingPhase, setRegeneratingPhase] = useState<"fading" | "streaming" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const closeBudgetModal = useCallback(() => setBudgetModalOpen(false), []);
  const [rateLimitedUntil, setRateLimitedUntil] = useState<number | null>(null);
  const [generatingTitleForId, setGeneratingTitleForId] = useState<string | null>(null);
  // Temporary Chat: lives only in memory for the lifetime of this page  -
  // never written to IndexedDB/the server, gone entirely on refresh.
  const [isTemporary, setIsTemporary] = useState(false);
  const [tempConversation, setTempConversation] = useState<Conversation | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Explicit retries are new billable attempts. Rate-limit resends retain the
  // same attempt ID, so transport retries cannot spend for a turn twice.
  const requestAttemptsRef = useRef(new Map<string, string>());
  useEffect(() => {
    requestAttemptsRef.current.clear();
  }, [uid]);
  /** Timestamp of the last periodic in-stream checkpoint save (see INCREMENTAL_SAVE_THROTTLE_MS)  -  shared across turns, just a rolling rate limiter. */
  const lastIncrementalSaveRef = useRef(0);
  /** Pending auto-resend for a message that got bounced by the per-minute rate limit  -  cleared once it fires or the message is cancelled from the queue. */
  const rateLimitRetryRef = useRef<{
    messageId: string;
    timeout: ReturnType<typeof setTimeout>;
  } | null>(null);

  // `streaming` (state) drives rendering; this ref mirrors it so send() can
  // make its immediate-vs-queued decision synchronously, without waiting on
  // a re-render  -  set alongside every setStreaming call below.
  const streamingRef = useRef(false);
  // Always-current mirror of whichever conversation (temp or persistent) is
  // actually on screen. State setters are the source of truth for rendering,
  // but decision points (queue cap checks, "what's next in the queue") need
  // a synchronously-readable snapshot that isn't subject to stale-closure
  // staleness across awaited network calls  -  this ref is that snapshot,
  // kept current both by the effect below and by patchMessage/removeMessage.
  //
  // Update this mirror synchronously before publishing React state so rapid
  // sends and queue handoffs always see the most recent message list.
  const activeConvRef = useRef<Conversation | null>(null);
  useEffect(() => {
    activeConvRef.current = isTemporary ? tempConversation : activeConversation;
  }, [activeConversation, tempConversation, isTemporary]);

  // Live mirror of memories/{uid}, kept via a real-time subscription (same
  // service used by the Settings > Memory page) so relevance scoring
  // at send-time (see computeMemoryContext calls in dispatchTurn/regenerate/
  // editMessage) never costs a server read of its own  -  it's just reading
  // an array already sitting in memory. A ref (not state) because it's only
  // ever read synchronously at message-send time, never rendered.
  const memoriesRef = useRef<StoredMemory[]>([]);
  useEffect(() => {
    if (!uid) {
      memoriesRef.current = [];
      return;
    }
    return subscribeMemories(
      (items) => {
        memoriesRef.current = items;
      },
      (e) => console.warn("[chat] memories subscription failed:", e),
    );
  }, [uid]);

  // Cancel any pending rate-limit auto-resend on unmount so it doesn't fire
  // (and try to touch state) after the hook is gone.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (rateLimitRetryRef.current) {
        clearTimeout(rateLimitRetryRef.current.timeout);
        rateLimitRetryRef.current = null;
      }
    };
  }, []);

  // Best-effort last-resort checkpoint if the tab is hidden/closed mid-stream
  //  -  the periodic checkpoint inside dispatchTurn's onChunk (see
  // INCREMENTAL_SAVE_THROTTLE_MS) only fires on a token boundary, and
  // browsers give no guaranteed time to run async work during unload, so
  // this just fires whatever's already on screen (activeConvRef  -  a
  // legitimate "best effort, one render behind is fine" read, not used to
  // construct anything authoritative) without waiting on it.
  useEffect(() => {
    const flush = () => {
      if (!streamingRef.current || isTemporary || !uid) return;
      const conv = activeConvRef.current;
      if (conv) void saveConversation(uid, conv);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [uid, isTemporary]);

  // Ids of conversations whose most recent local (IndexedDB) save failed  -
  // in-memory only, just enough to avoid repeat-warning on every subsequent
  // save of the same conversation within this session. Not a durable retry
  // queue: an IDB failure usually means IDB itself is degraded/blocked in
  // this tab, so persisting a "retry list" back to IDB would be circular.
  const failedLocalSaveIdsRef = useRef<Set<string>>(new Set());

  /**
   * Thin wrapper around agentLocal's saveConversation that turns a silent
   * local-save failure (quota exceeded, blocked transaction, private-mode
   * restrictions, ...) into a one-time, non-blocking warning instead of
   * nothing  -  previously such a failure vanished into a console.error with
   * zero user-facing signal, on top of no retry at all.
   */
  const persistConversation = useCallback(
    async (uid: string, conv: Conversation): Promise<boolean> => {
      const ok = await saveConversation(uid, conv);
      if (ok) {
        await addPendingSync(uid, conv.id, conv.updatedAt);
        failedLocalSaveIdsRef.current.delete(conv.id);
      } else if (!failedLocalSaveIdsRef.current.has(conv.id)) {
        failedLocalSaveIdsRef.current.add(conv.id);
        candyBarState.show({
          message: t(
            "agent.localSaveFailed",
            "Couldn't save your last message on this device  -  it may not survive a refresh.",
          ),
          closeLabel: t("common.close"),
        });
      }
      return ok;
    },
    [t],
  );

  /**
   * Enqueues a conversation for a later server-backup retry  -  called when
   * `agentApi.saveConversation` fails even after its own bounded retry gives up.
   * The conversation itself is already safe in IndexedDB by this point
   * (`persistConversation` above); this only tracks that the *cloud* copy
   * still needs to catch up, drained on next mount (see the history-sync
   * effect below).
   */
  const markCloudSyncPending = useCallback(
    (conv: Conversation) => {
      if (!uid) return;
      void addPendingSync(uid, conv.id, conv.updatedAt);
    },
    [uid],
  );

  /**
   * Adopts the server's authoritative `updatedAt` (returned by a successful
   * `agentApi.saveConversation`) into the local copy  -  see
   * `reconcileServerTimestamp`'s doc comment in agentLocal.ts for why this
   * matters (clock skew between devices) and why it's safe to fire without
   * awaiting (it no-ops if a newer local change already superseded `conv`).
   */
  const reconcileCloudTimestamp = useCallback(
    (conv: Conversation, serverUpdatedAt: number) => {
      if (!uid) return;
      void reconcileServerTimestamp(uid, conv.id, conv.updatedAt, serverUpdatedAt);
      void removePendingSync(uid, conv.id, conv.updatedAt);
    },
    [uid],
  );

  const queuedCount = useMemo(
    () => activeConversation?.messages.filter((m) => m.role === "user" && m.queued).length ?? 0,
    [activeConversation],
  );

  /**
   * Patches one message by id against whichever state (temp/persistent) is
   * live, reading from the LATEST state rather than a closured snapshot  -
   * safe to interleave with an unrelated concurrent update (e.g. removing a
   * queued bubble while a different message is mid-stream) without either
   * clobbering the other. Updates `activeConvRef` in lockstep so callers can
   * read the result back synchronously right after calling this.
   */
  const patchMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      patch: (m: ConversationMessage) => ConversationMessage,
    ) => {
      const current = activeConvRef.current;
      if (!current || current.id !== conversationId) return;
      const next = {
        ...current,
        messages: current.messages.map((message) =>
          message.id === messageId ? patch(message) : message,
        ),
      };
      activeConvRef.current = next;
      setActiveConversation(next);
      if (isTemporary) setTempConversation(next);
    },
    [isTemporary],
  );

  const publishConversation = useCallback(
    (conversation: Conversation) => {
      if (activeConvRef.current?.id !== conversation.id) return;
      activeConvRef.current = conversation;
      setActiveConversation(conversation);
      if (isTemporary) setTempConversation(conversation);
    },
    [isTemporary],
  );

  /** Same guarantees as patchMessage, for dropping a message entirely (empty placeholder cleanup, queue cancellation). */
  const removeMessage = useCallback(
    (conversationId: string, messageId: string) => {
      const current = activeConvRef.current;
      if (!current || current.id !== conversationId) return;
      const next = {
        ...current,
        messages: current.messages.filter((message) => message.id !== messageId),
      };
      activeConvRef.current = next;
      setActiveConversation(next);
      if (isTemporary) setTempConversation(next);
    },
    [isTemporary],
  );

  // Persist active conversation id so it survives refresh / navigation.
  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (isTemporary) return;
    if (activeId) {
      hasMountedRef.current = true;
      accountLocalStorage.setItem(LAST_CONV_KEY, activeId);
    } else if (hasMountedRef.current) {
      accountLocalStorage.removeItem(LAST_CONV_KEY);
    }
  }, [activeId, isTemporary]);

  useEffect(() => {
    if (!uid) setIsChatIndexLoading(authLoading);
  }, [uid, authLoading]);

  // Load once per account. Token/profile refreshes must not restart cloud pagination.
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setIsChatIndexLoading(true);

    (async () => {
      const idx = await getIndex(uid);
      if (cancelled) return;
      setIndex(idx);
      setIsChatIndexLoading(false);
      // Always pull from the cloud and merge so conversations created on other
      // devices show up here too (cross-device sync), not just on a fresh device.
      try {
        const convs = await agentApi.fetchHistory();
        if (!cancelled && convs.length) await mergeImport(uid, convs);
      } catch (e) {
        // Offline or backend unavailable  -  stay local-only.
        console.warn("[chat] history sync skipped:", e);
      }

      // Retry any conversations whose server backup failed on a previous
      // session/tab and never got resynced (see markCloudSyncPending)  -
      // piggybacks on this same mount-time round trip rather than polling.
      // Re-reads each one's CURRENT content from IndexedDB rather than
      // trusting the queue entry, since something newer may have saved
      // locally since the failure was recorded.
      try {
        const pending = await getPendingSync(uid);
        for (const p of pending) {
          if (cancelled) return;
          const conv = await getConversation(uid, p.conversationId);
          if (!conv) {
            await removePendingSync(uid, p.conversationId);
            continue;
          }
          try {
            const serverUpdatedAt = await agentApi.saveConversation(conv);
            await reconcileServerTimestamp(uid, conv.id, conv.updatedAt, serverUpdatedAt);
            await removePendingSync(uid, p.conversationId, conv.updatedAt);
          } catch (e) {
            console.warn("[chat] pending cloud sync retry failed:", e);
          }
        }
      } catch (e) {
        console.warn("[chat] pending cloud sync drain skipped:", e);
      }
    })();

    const onUpdated = async () => {
      const idx = await getIndex(uid);
      if (!cancelled) setIndex(idx);
    };
    window.addEventListener(AGENT_UPDATED_EVENT, onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(AGENT_UPDATED_EVENT, onUpdated);
    };
  }, [uid]);

  const conversationSelectionRef = useRef(0);
  const restoredRef = useRef(agentNavigationState.getSnapshot()?.uid === uid);
  const newChat = useCallback(() => {
    restoredRef.current = true;
    conversationSelectionRef.current += 1;
    activeConvRef.current = null;
    accountLocalStorage.removeItem(LAST_CONV_KEY);
    setIsTemporary(false);
    setActiveId(null);
    setActiveConversation(null);
    setError(null);
  }, [accountLocalStorage]);

  // Starts a fresh Temporary Chat session, or  -  if one is already running this
  // page-load (the user merely navigated away to another conversation)  -
  // resumes it right where it left off.
  const startTemporaryChat = useCallback(() => {
    setIsTemporary(true);
    setError(null);
    if (tempConversation) {
      setActiveId(tempConversation.id);
      setActiveConversation(tempConversation);
    } else {
      setActiveId(null);
      setActiveConversation(null);
    }
  }, [tempConversation]);

  const endTemporaryChat = useCallback(() => {
    setIsTemporary(false);
    setTempConversation(null);
    setActiveId(null);
    setActiveConversation(null);
    setError(null);
  }, []);

  const selectConversation = useCallback(
    async (id: string) => {
      if (!uid) return;
      setIsTemporary(false);
      setError(null);
      const selection = ++conversationSelectionRef.current;
      const conv = await getConversation(uid, id);
      if (selection !== conversationSelectionRef.current) return;
      setActiveConversation(conv);
      setActiveId(id);
      // Auto-clear unread on open (email-like)  -  inlined rather than calling
      // markUnread so this doesn't have to depend on it being declared first.
      if (conv?.unread) {
        const cleared = await setUnread(uid, id, false);
        if (cleared && selection === conversationSelectionRef.current)
          setActiveConversation(cleared);
        void agentApi
          .saveConversationMeta({ conversationId: id, unread: false })
          .catch((e) => console.warn("[chat] cloud save (unread clear) failed:", e));
      }
    },
    [uid],
  );

  // Authoritative existence check straight against IndexedDB (not the `index`
  // state, which can lag behind right after mount or a cross-device delete
  // merge)  -  used e.g. before opening an archived response's source chat.
  const conversationExists = useCallback(
    async (id: string) => {
      if (!uid) return false;
      const conv = await getConversation(uid, id);
      return conv != null;
    },
    [uid],
  );

  // Restore the last active conversation on mount (after index loads).
  useEffect(() => {
    if (!uid || restoredRef.current || activeId) return;
    if (index.length === 0) return;
    const lastId = accountLocalStorage.getItem(LAST_CONV_KEY);
    if (!lastId) return;
    const exists = index.some((m) => m.id === lastId);
    if (!exists) {
      accountLocalStorage.removeItem(LAST_CONV_KEY);
      return;
    }
    restoredRef.current = true;
    void selectConversation(lastId);
  }, [uid, index, activeId, selectConversation]);

  const remove = useCallback(
    async (id: string) => {
      if (!uid) return;
      await deleteConversation(uid, id);
      if (activeId === id) {
        setActiveId(null);
        setActiveConversation(null);
        accountLocalStorage.removeItem(LAST_CONV_KEY);
      }
      // Tiny tombstone append (no message content)  -  makes the delete stick
      // across devices instead of just this one, without ever re-uploading
      // the conversation. See mergeImport's `deleted` handling.
      void agentApi
        .saveConversationMeta({ conversationId: id, deleted: true })
        .catch((e) => console.warn("[chat] cloud delete failed:", e));
    },
    [uid, activeId],
  );

  const toggleStar = useCallback(
    async (id: string) => {
      if (!uid) return;
      const conv =
        activeConvRef.current?.id === id ? activeConvRef.current : await getConversation(uid, id);
      if (!conv) return;
      const nextStarred = !conv.starred;
      const updated = await setStarred(uid, id, nextStarred);
      if (updated && activeConvRef.current?.id === id) {
        setActiveConversation(updated);
        activeConvRef.current = updated;
      }
      void agentApi
        .saveConversationMeta({ conversationId: id, starred: nextStarred })
        .catch((e) => console.warn("[chat] cloud save (star) failed:", e));
    },
    [uid],
  );

  const markUnread = useCallback(
    async (id: string, unread: boolean) => {
      if (!uid) return;
      const updated = await setUnread(uid, id, unread);
      if (updated && activeConvRef.current?.id === id) {
        setActiveConversation(updated);
        activeConvRef.current = updated;
      }
      void agentApi
        .saveConversationMeta({ conversationId: id, unread })
        .catch((e) => console.warn("[chat] cloud save (unread) failed:", e));
    },
    [uid],
  );

  const rename = useCallback(
    async (id: string, title: string) => {
      if (!uid) return;
      const trimmed = title.trim();
      if (!trimmed) return;
      const updated = await renameConversation(uid, id, trimmed);
      if (updated && activeConvRef.current?.id === id) {
        setActiveConversation(updated);
        activeConvRef.current = updated;
      }
      void agentApi
        .saveConversationMeta({ conversationId: id, title: trimmed })
        .catch((e) => console.warn("[chat] cloud save (rename) failed:", e));
    },
    [uid],
  );

  const maybeTitle = useCallback(
    async (conv: Conversation, generatedTitle: string | undefined): Promise<string | undefined> => {
      if (!uid || !isDefaultConversationTitle(conv.title)) return;
      const first = conv.messages.find((message) => message.role === "user" && !message.queued);
      if (!first) return;
      const title =
        normalizeConversationTitle(generatedTitle) || fallbackConversationTitle(first.content);
      setGeneratingTitleForId(conv.id);
      try {
        const result = await setGeneratedConversationTitle(uid, conv.id, title);
        if (!result) return;
        const actualTitle = result.conversation.title;
        setIndex(await getIndex(uid));
        setActiveConversation((current) =>
          current?.id === conv.id ? { ...current, title: actualTitle } : current,
        );
        if (activeConvRef.current?.id === conv.id)
          activeConvRef.current = { ...activeConvRef.current, title: actualTitle };
        if (result.changed)
          void agentApi
            .saveConversationMeta({ conversationId: conv.id, title: actualTitle })
            .catch(() => markCloudSyncPending(result.conversation));
        return actualTitle;
      } catch (error) {
        console.warn("[chat] auto-title persistence failed", error);
      } finally {
        setGeneratingTitleForId((current) => (current === conv.id ? null : current));
      }
    },
    [uid, markCloudSyncPending],
  );

  /** Shared /api/chat error → UI-state mapping, used by both send() and regenerate(). */
  const handleChatRequestError = useCallback(
    (e: ChatRequestError) => {
      switch (e.code) {
        case "rate_limit":
          // Show the inline "wait Ns" countdown in the thread.
          setRateLimitedUntil(Date.now() + (e.retryAfterMs ?? 0));
          break;
        case "quota_exhausted":
          setError(null);
          setBudgetModalOpen(true);
          break;
        case "request_uncertain":
          setError(t("agent.requestUncertain"));
          break;
        case "provider_unfunded":
          setError(
            t(
              "agent.providerUnfunded",
              "The AI service is out of API credits. Restore its credits to continue.",
            ),
          );
          break;
        case "provider_not_configured":
          setError(t("agent.providerNotConfigured"));
          break;
        case "provider_key_rejected":
          setError(t("agent.providerKeyRejected"));
          break;
        case "provider_model_unknown":
          setError(t("agent.providerModelUnknown"));
          break;
        case "provider_unreachable":
          setError(t("agent.providerUnreachable"));
          break;
        case "price_unknown":
          setError(t("agent.priceUnknown"));
          break;
        case "provider_timeout":
          setError(t("agent.providerTimeout"));
          break;
        case "recovery_unavailable":
          setError(t("agent.recoveryUnavailable"));
          break;
        case "response_interrupted":
          setError(t("agent.responseInterrupted"));
          break;
        case "context_too_large":
          setError(t("agent.contextTooLarge"));
          break;
        default:
          setError(t("agent.errorGeneric", "Something went wrong. Please try again."));
      }
    },
    [t],
  );

  // Holds the latest dispatchTurn closure so advanceQueue (defined first, to
  // keep dispatchTurn's own deps acyclic) always calls into current
  // uid/language/etc. without the two needing to reference each other
  // directly at definition time.
  const dispatchTurnRef = useRef<(conv: Conversation, userMessageId: string) => Promise<void>>(
    async () => {},
  );

  /** After a turn settles, hands the next queued message (if any) straight to dispatchTurn  -  this is what makes the queue self-drive. */
  const advanceQueue = useCallback(() => {
    const conv = activeConvRef.current;
    if (!conv || streamingRef.current || rateLimitRetryRef.current) return;
    const next = conv.messages.find((m) => m.role === "user" && m.queued);
    if (next) void dispatchTurnRef.current(conv, next.id);
  }, []);

  /**
   * Actually sends one turn to the model: `userMessageId` must already exist
   * in `conv.messages`. Splices in the assistant placeholder, streams the
   * response, persists, and  -  unless a hard error suggests further sends
   * would fail the same way  -  hands off to the next queued message.
   */
  const dispatchTurn = useCallback(
    async (
      conv: Conversation,
      userMessageId: string,
      options?: Pick<SendOptions, "modelId" | "webSearch">,
    ) => {
      if (!uid || streamingRef.current || rateLimitRetryRef.current) return;
      const msgIndex = conv.messages.findIndex((m) => m.id === userMessageId);
      if (msgIndex === -1) return; // cancelled from the queue before its turn came up
      const userMsg = conv.messages[msgIndex];
      if (userMsg.role !== "user") return;

      const modelId = options?.modelId ?? userMsg.queuedOptions?.modelId ?? "default";
      const webSearch = options?.webSearch ?? userMsg.queuedOptions?.webSearch ?? false;

      setError(null);
      setRateLimitedUntil(null);
      // Not `webSearch`  -  that's only whether search was *available* for this
      // turn, not whether the model actually used it. Set for real once
      // onHeaders reports a genuine search call (see chat.ts/xai.ts).
      setSearchingWeb(false);

      const now = Date.now();
      const assistantMsg: ConversationMessage = {
        id: uuid(),
        role: "assistant",
        content: "",
        timestamp: now + 1,
      };
      // Only this turn and everything before it  -  later queued messages
      // haven't happened yet as far as the model is concerned.
      const historyForWire = conv.messages.slice(0, msgIndex + 1);
      const dispatchedUserMsg: ConversationMessage = {
        ...userMsg,
        queued: false,
        // Keep the dispatched provider available if this turn needs a retry.
        queuedOptions: { modelId, webSearch },
      };

      let working: Conversation = {
        ...conv,
        messages: [
          ...conv.messages.slice(0, msgIndex),
          dispatchedUserMsg,
          assistantMsg,
          ...conv.messages.slice(msgIndex + 1),
        ],
        updatedAt: now,
      };

      setActiveId(working.id);
      setActiveConversation(working);
      if (isTemporary) setTempConversation(working);
      activeConvRef.current = working;
      setStreaming(true);
      streamingRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;
      let shouldAdvance = true;
      // Local, synchronous mirror of the streamed text  -  NOT derived from
      // activeConvRef (which only reflects patchMessage's writes once React
      // gets around to flushing them, not immediately). This is what the
      // success/abort paths below use to build whatever actually gets
      // persisted, so persistence never depends on React's render timing.
      let streamedText = "";
      let streamedParts: AgentResponsePart[] = [];

      // Splices `patch` onto the assistant placeholder within `messages`,
      // used below to build the exact object handed to saveConversation
      // instead of ever reading activeConvRef.current for that purpose.
      const latestMessages = () =>
        activeConvRef.current?.id === working.id
          ? activeConvRef.current.messages
          : working.messages;
      const applyToAssistant = (
        messages: ConversationMessage[],
        patch: Partial<ConversationMessage>,
      ) => messages.map((m) => (m.id === assistantMsg.id ? { ...m, ...patch } : m));

      try {
        // Keep persistence under the same cancellation/cleanup lifecycle.
        if (!isTemporary) await persistConversation(uid, working);
        controller.signal.throwIfAborted();
        const memoryContext = computeMemoryContext(memoriesRef.current, dispatchedUserMsg.content);

        controller.signal.throwIfAborted();
        const result = await agentApi.sendMessage({
          requestId: requestAttemptsRef.current.get(userMessageId) ?? userMessageId,
          conversationId: working.id,
          title: working.title,
          language,
          memoryContext,
          messages: historyForWire,
          modelId,
          webSearch,
          includeConversationTitle:
            historyForWire.filter((message) => message.role === "user").length === 1,
          signal: controller.signal,
          onTitle: (title) => {
            if (isTemporary) return;
            void maybeTitle(working, title).then((actualTitle) => {
              if (actualTitle) working = { ...working, title: actualTitle };
            });
          },
          onHeaders: ({ searched }) => setSearchingWeb(searched),
          onParts: (parts) => {
            streamedParts = parts;
            working = { ...working, messages: applyToAssistant(latestMessages(), { parts }) };
            patchMessage(working.id, assistantMsg.id, (message) => ({ ...message, parts }));
          },
          onChunk: (delta) => {
            streamedText += delta;
            const visible = streamedText;

            patchMessage(working.id, assistantMsg.id, (m) => ({
              ...m,
              content: visible,
            }));
            // Periodic checkpoint so a crash/refresh/tab-close mid-stream
            // loses at most a fraction of a second of text, not the whole
            // in-flight reply  -  throttled, and built from the stripped
            // `visible` text (never the raw marker) for the same reason the
            // final save below always persists stripped content too.
            if (!isTemporary) {
              const nowTs = Date.now();
              if (nowTs - lastIncrementalSaveRef.current >= INCREMENTAL_SAVE_THROTTLE_MS) {
                lastIncrementalSaveRef.current = nowTs;
                const checkpoint: Conversation = {
                  ...working,
                  messages: applyToAssistant(latestMessages(), {
                    content: visible,
                    parts: streamedParts,
                  }),
                };
                void persistConversation(uid, checkpoint);
              }
            }
          },
        });

        const full = result.text;
        const skillFields = {
          ...resolveSkillFields(result.artifacts, result.parts),
          responseMeta: result.responseMeta,
        };
        if (result.artifacts.some((artifact) => artifact.skillId === "memory_save"))
          notifyMemoriesChanged();

        patchMessage(working.id, assistantMsg.id, (m) => ({
          ...m,
          content: full || m.content,
          timestamp: Date.now(),
          ...skillFields,
          citations: result.citations.length > 0 ? result.citations : undefined,
        }));

        const settled: Conversation = {
          ...working,
          messages: applyToAssistant(latestMessages(), {
            content: full || streamedText,
            timestamp: Date.now(),
            ...skillFields,
            citations: result.citations.length > 0 ? result.citations : undefined,
          }),
          updatedAt: Date.now(),
        };
        publishConversation(settled);
        if (!isTemporary) {
          await persistConversation(uid, settled);
          void logMessageTiming(uid, {
            messageId: assistantMsg.id,
            promptSentAt: now,
            responseReceivedAt: Date.now(),
          });
          // Back up to the server (cross-device). Non-blocking; IDB is source of truth.
          void agentApi
            .saveConversation(settled)
            .then((serverUpdatedAt) => reconcileCloudTimestamp(settled, serverUpdatedAt))
            .catch((e) => {
              console.warn("[chat] cloud save failed:", e);
              markCloudSyncPending(settled);
            });
          void maybeTitle(settled, result.title);
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") {
          // User clicked stop  -  keep the partial assistant text as-is, flag
          // it as interrupted (drives the "the assistant was interrupted!" notice),
          // then (shouldAdvance stays true) move straight to the next
          // queued turn. Actions already fired before the abort still run to
          // completion (they're not cancelled)  -  wait for them so the notice
          // reflects their real outcome rather than nothing.
          patchMessage(working.id, assistantMsg.id, (m) => ({
            ...m,
            interrupted: true,
          }));
          const settled: Conversation = {
            ...working,
            messages: applyToAssistant(latestMessages(), {
              content: streamedText,
              parts: streamedParts,
              timestamp: Date.now(),
              interrupted: true,
            }),
            updatedAt: Date.now(),
          };
          publishConversation(settled);
          if (!isTemporary) {
            await persistConversation(uid, settled);
            void agentApi
              .saveConversation(settled)
              .then((serverUpdatedAt) => reconcileCloudTimestamp(settled, serverUpdatedAt))
              .catch((err) => {
                console.warn("[chat] cloud save (abort) failed:", err);
                markCloudSyncPending(settled);
              });
          }
        } else if (e instanceof ChatRequestError && e.code === "rate_limit") {
          handleChatRequestError(e); // sets rateLimitedUntil for the inline countdown

          // Drop the empty assistant placeholder and put the user's message
          // back in the queue  -  same bubble, no duplicate  -  so it auto-resends
          // the moment the per-minute window frees up instead of leaving the
          // user to notice and resend it themselves.
          removeMessage(working.id, assistantMsg.id);
          patchMessage(working.id, userMessageId, (m) => ({
            ...m,
            queued: true,
            queuedOptions: { modelId, webSearch },
          }));
          const reverted: Conversation = {
            ...working,
            messages: latestMessages()
              .filter((m) => m.id !== assistantMsg.id)
              .map((m) =>
                m.id === userMessageId
                  ? {
                      ...m,
                      queued: true,
                      queuedOptions: { modelId, webSearch },
                    }
                  : m,
              ),
          };
          publishConversation(reverted);
          if (!isTemporary) await persistConversation(uid, reverted);
          shouldAdvance = false;

          const conversationId = working.id;
          const retryAfterMs = Math.max(1000, e.retryAfterMs ?? 5000);
          const attempt = () => {
            const latest = activeConvRef.current;
            if (!latest || latest.id !== conversationId) {
              rateLimitRetryRef.current = null;
              advanceQueue();
              return; // The active conversation may have its own queued turn.
            }
            const stillQueued = latest.messages.some((m) => m.id === userMessageId && m.queued);
            if (!stillQueued) {
              rateLimitRetryRef.current = null;
              return; // cancelled from the queue in the meantime
            }
            if (streamingRef.current) {
              // Another turn is mid-flight  -  check back shortly rather than
              // dropping the auto-resend.
              rateLimitRetryRef.current = {
                messageId: userMessageId,
                timeout: setTimeout(attempt, 500),
              };
              return;
            }
            rateLimitRetryRef.current = null;
            void dispatchTurnRef.current(latest, userMessageId);
          };
          rateLimitRetryRef.current = {
            messageId: userMessageId,
            timeout: setTimeout(attempt, retryAfterMs),
          };
        } else {
          console.error("[chat] message failed:", e);
          if (e instanceof ChatRequestError) handleChatRequestError(e);
          else setError(t("agent.errorGeneric", "Something went wrong. Please try again."));
          // Drop the empty assistant placeholder so the user can retry, and
          // don't keep hammering the rest of the queue into the same error.
          const hasPartial = Boolean(streamedText || streamedParts.length);
          if (hasPartial)
            patchMessage(working.id, assistantMsg.id, (message) => ({
              ...message,
              parts: streamedParts,
              interrupted: true,
            }));
          else removeMessage(working.id, assistantMsg.id);
          const reverted: Conversation = {
            ...working,
            messages: hasPartial
              ? applyToAssistant(latestMessages(), {
                  content: streamedText,
                  parts: streamedParts,
                  interrupted: true,
                })
              : latestMessages().filter((m) => m.id !== assistantMsg.id),
          };
          publishConversation(reverted);
          if (!isTemporary) await persistConversation(uid, reverted);
          shouldAdvance = false;
        }
      } finally {
        setStreaming(false);
        streamingRef.current = false;
        setSearchingWeb(false);
      }

      if (shouldAdvance) advanceQueue();
    },
    [
      uid,
      isTemporary,
      language,
      t,
      maybeTitle,
      handleChatRequestError,
      patchMessage,
      removeMessage,
      advanceQueue,
      publishConversation,
    ],
  );

  useEffect(() => {
    dispatchTurnRef.current = dispatchTurn;
  }, [dispatchTurn]);

  // Recovery net: if the active conversation was just loaded (fresh mount,
  // conversation switch, or a refresh that landed mid-queue) and it has a
  // queued message with nothing currently in flight, resume it. Without
  // this, a refresh between two queued sends would leave the later ones
  // stranded forever with no in-memory queue left to drive them.
  useEffect(() => {
    if (!uid || streamingRef.current) return;
    const conv = activeConversation;
    if (!conv) return;
    const stuck = conv.messages.find((m) => m.role === "user" && m.queued);
    if (stuck) void dispatchTurn(conv, stuck.id);
    // Deliberately keyed on conversation identity, not its full content  -
    // this should only fire when the ACTIVE conversation changes, not on
    // every streamed chunk (which also changes `activeConversation`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversation?.id, uid]);

  const send = useCallback(
    async (text: string, options?: SendOptions) => {
      const trimmed = text.trim();
      const pastedContents = options?.pastedContents;
      const hasPaste = !!pastedContents && pastedContents.length > 0;
      const images = attachImages(options?.images);
      const hasImages = !!images && images.length > 0;
      if (!trimmed && !hasPaste && !hasImages) return;
      if (!uid) {
        return;
      }

      const modelId = options?.modelId ?? "default";
      const webSearch = options?.webSearch === true;
      const now = Date.now();
      const current = activeConvRef.current;

      // If the trailing message is this exact same unanswered prompt (e.g.
      // retyped or pasted again after a failed reply), retry it in place
      // instead of appending a duplicate bubble  -  same effect as tapping
      // the retry fallback under it (see retryLastMessage).
      if (!streamingRef.current && current) {
        const last = current.messages[current.messages.length - 1];
        if (
          last &&
          last.role === "user" &&
          !last.queued &&
          !hasPaste &&
          !hasImages &&
          !last.pastedContents?.length &&
          !last.images?.length &&
          last.content.trim() === trimmed
        ) {
          requestAttemptsRef.current.set(last.id, uuid());
          void dispatchTurn(current, last.id, { modelId, webSearch });
          return;
        }
      }

      // Also queue behind a message that's currently waiting out a rate-limit
      // auto-resend  -  otherwise this new send would jump ahead of it and
      // answer out of order.
      const hasPendingMessage =
        current?.messages.some((m) => m.role === "user" && m.queued) ?? false;
      const willQueue = streamingRef.current || hasPendingMessage;

      if (willQueue) {
        const queuedNow =
          current?.messages.filter((m) => m.role === "user" && m.queued).length ?? 0;
        if (queuedNow >= MAX_QUEUED_MESSAGES) {
          candyBarState.show({
            message: t(
              "agent.queueFull",
              "You can queue up to {{max}} messages  -  wait for one to finish first.",
              { max: MAX_QUEUED_MESSAGES },
            ),
            closeLabel: t("common.close"),
          });
          return;
        }
      }

      const userMsg: ConversationMessage = {
        id: uuid(),
        role: "user",
        content: trimmed,
        timestamp: now,
        ...(hasPaste ? { pastedContents } : {}),
        ...(hasImages ? { images } : {}),
        // Always carried, not just while queued: `dispatchTurn` (called
        // immediately below when not queuing) reads modelId/webSearch back
        // out of `queuedOptions` regardless of whether this message ever
        // actually sat in the queue  -  the field name predates that reuse.
        queuedOptions: { modelId, webSearch },
        ...(willQueue ? { queued: true } : {}),
      };

      // Append to the active conversation, or start a new one.
      const base: Conversation = current
        ? {
            ...current,
            messages: [...current.messages, userMsg],
            updatedAt: now,
          }
        : {
            id: uuid(),
            title: isTemporary
              ? t("agent.temporaryChat", "Temporary Chat")
              : t("agent.newChat", "New Chat"),
            messages: [userMsg],
            createdAt: now,
            updatedAt: now,
          };

      if (hasImages && !isTemporary) {
        Promise.all((options?.images ?? []).map((image) => saveImage(base.id, image))).catch(
          (e) => {
            console.error("[chat] image save failed:", e);
            candyBarState.show({
              message: t("agent.imageSaveFailed"),
              closeLabel: t("common.close"),
              duration: 4000,
            });
          },
        );
      }

      setActiveId(base.id);
      setActiveConversation(base);
      if (isTemporary) setTempConversation(base);
      activeConvRef.current = base;

      // Temporary Chat: never touches IndexedDB or the server  -  in-memory only.
      if (willQueue) {
        if (!isTemporary) await persistConversation(uid, base);
        advanceQueue();
        return;
      }
      // dispatchTurn saves the prompt and placeholder together. Enter it
      // before any await so a second send joins the queue immediately.
      void dispatchTurn(base, userMsg.id);
    },
    [uid, user, isTemporary, t, dispatchTurn, advanceQueue],
  );

  /** Cancels a message that's still sitting in the queue  -  no-ops if it's already being answered or gone. */
  const removeQueuedMessage = useCallback(
    (messageId: string) => {
      const conv = activeConvRef.current;
      if (!conv) return;
      const msg = conv.messages.find((m) => m.id === messageId);
      if (!msg || !msg.queued) return;
      if (rateLimitRetryRef.current?.messageId === messageId) {
        clearTimeout(rateLimitRetryRef.current.timeout);
        rateLimitRetryRef.current = null;
        setRateLimitedUntil(null);
      }
      removeMessage(conv.id, messageId);
      const updated: Conversation = {
        ...conv,
        messages: conv.messages.filter((m) => m.id !== messageId),
      };
      if (!isTemporary && uid) void persistConversation(uid, updated);
      advanceQueue();
    },
    [isTemporary, uid, removeMessage, advanceQueue],
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  /**
   * Retries the trailing user message that never got a reply  -  dispatchTurn's
   * generic-failure path (see its catch's `else` branch) drops the empty
   * assistant placeholder and leaves the user bubble as the last message
   * with nothing after it. Re-dispatches that exact message id, so the same
   * bubble gets its response with no duplicate added to the thread. No-ops
   * if nothing is trailing unanswered or a turn is already in flight.
   */
  const retryLastMessage = useCallback(
    (options?: Pick<SendOptions, "modelId" | "webSearch">) => {
      if (streamingRef.current) return;
      const conv = activeConvRef.current;
      if (!conv) return;
      const last = conv.messages[conv.messages.length - 1];
      if (!last || last.role !== "user" || last.queued) return;
      requestAttemptsRef.current.set(last.id, uuid());
      void dispatchTurn(conv, last.id, options);
    },
    [dispatchTurn],
  );

  const regenerate = useCallback(
    async (messageId: string, options?: SendOptions) => {
      if (streamingRef.current) return;
      if (!uid) return;
      const conv = activeConvRef.current;
      if (!conv) return;
      const msgIndex = conv.messages.findIndex((m) => m.id === messageId);
      const target = msgIndex >= 0 ? conv.messages[msgIndex] : null;
      if (!target || target.role !== "assistant") return;

      setError(null);
      setRateLimitedUntil(null);

      const modelId = options?.modelId ?? "default";
      const webSearch = options?.webSearch === true;
      // Not a guess from the toggle  -  see the matching comment in dispatchTurn.
      setSearchingWeb(false);

      // Only the messages before this one are context  -  anything after it is
      // left untouched regardless of what this regenerate produces.
      const historyForRequest = conv.messages.slice(0, msgIndex);

      setRegeneratingMessageId(messageId);
      setRegeneratingPhase("fading");
      setStreaming(true);
      streamingRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;

      // Let the current response visibly fade before it's replaced.
      await new Promise((resolve) => setTimeout(resolve, REGENERATE_FADE_MS));
      if (controller.signal.aborted) {
        setRegeneratingMessageId(null);
        setRegeneratingPhase(null);
        setStreaming(false);
        streamingRef.current = false;
        setSearchingWeb(false);
        return;
      }
      setRegeneratingPhase("streaming");

      // The response being replaced becomes variant 0 the first time this
      // message is ever regenerated; later regenerates just append to it.
      const baseVariants: ResponseVariant[] =
        target.variants && target.variants.length > 0
          ? target.variants
          : [
              {
                id: target.id,
                content: target.content,
                timestamp: target.timestamp,
                modelId,
                skillId: target.skillId,
                skillData: target.skillData,
                skillArtifactId: target.skillArtifactId,
                parts: target.parts,
                interrupted: target.interrupted,
                responseMeta: target.responseMeta,
              },
            ];
      const now = Date.now();
      const newVariantId = uuid();
      const nextVariants: ResponseVariant[] = [
        ...baseVariants,
        { id: newVariantId, content: "", timestamp: now, modelId },
      ];
      const newActiveIndex = nextVariants.length - 1;

      const applyToMessage = (msgs: ConversationMessage[], patch: Partial<ConversationMessage>) =>
        msgs.map((m) => (m.id === messageId ? { ...m, ...patch } : m));

      let working: Conversation = {
        ...conv,
        messages: applyToMessage(
          activeConvRef.current?.id === conv.id ? activeConvRef.current.messages : conv.messages,
          {
            content: "",
            timestamp: now,
            skillId: undefined,
            skillData: undefined,
            skillArtifactId: undefined,
            parts: undefined,
            interrupted: false,
            variants: nextVariants,
            activeVariantIndex: newActiveIndex,
          },
        ),
      };
      const latestMessages = () =>
        activeConvRef.current?.id === working.id
          ? activeConvRef.current.messages
          : working.messages;
      publishConversation(working);

      // Raw (un-stripped) accumulator  -  extractActionMarkers needs the FULL
      // text seen so far on every call, not the already-stripped display
      // content, or a marker split across chunks could re-appear once its
      // closing bracket arrives.
      let rawText = "";
      let streamedParts: AgentResponsePart[] = [];

      let shouldAdvance = true;
      try {
        const memoryContext = computeMemoryContext(
          memoriesRef.current,
          [...historyForRequest].reverse().find((m) => m.role === "user")?.content ?? "",
        );

        controller.signal.throwIfAborted();
        const result = await agentApi.sendMessage({
          requestId: newVariantId,
          conversationId: working.id,
          title: working.title,
          memoryContext,
          language,
          messages: historyForRequest,
          modelId,
          webSearch,
          includeConversationTitle:
            isDefaultConversationTitle(working.title) &&
            historyForRequest.filter((message) => message.role === "user").length === 1,
          signal: controller.signal,
          onTitle: (title) => {
            if (isTemporary) return;
            void maybeTitle(working, title).then((actualTitle) => {
              if (actualTitle) working = { ...working, title: actualTitle };
            });
          },
          onHeaders: ({ searched }) => setSearchingWeb(searched),
          onParts: (parts) => {
            streamedParts = parts;
            working = { ...working, messages: applyToMessage(latestMessages(), { parts }) };
            publishConversation(working);
          },
          onChunk: (delta) => {
            rawText += delta;
            const visible = rawText;

            working = {
              ...working,
              messages: applyToMessage(latestMessages(), { content: visible }),
            };
            publishConversation(working);
          },
        });

        const full = result.text;
        const skillFields = {
          ...resolveSkillFields(result.artifacts, result.parts),
          responseMeta: result.responseMeta,
        };
        if (result.artifacts.some((artifact) => artifact.skillId === "memory_save"))
          notifyMemoriesChanged();

        const finalVariants = nextVariants.map((v) =>
          v.id === newVariantId
            ? {
                ...v,
                content: full || v.content,
                timestamp: Date.now(),
                skillId: skillFields.skillId,
                skillData: skillFields.skillData,
                skillArtifactId: skillFields.skillArtifactId,
                parts: skillFields.parts,
                citations: result.citations.length > 0 ? result.citations : undefined,
              }
            : v,
        );
        const finalConv: Conversation = {
          ...working,
          messages: applyToMessage(latestMessages(), {
            content: full || "",
            timestamp: Date.now(),
            ...skillFields,
            citations: result.citations.length > 0 ? result.citations : undefined,
            variants: finalVariants,
            activeVariantIndex: newActiveIndex,
          }),
          updatedAt: Date.now(),
        };
        publishConversation(finalConv);

        if (!isTemporary) {
          await persistConversation(uid, finalConv);
          void agentApi
            .saveConversation(finalConv)
            .then((serverUpdatedAt) => reconcileCloudTimestamp(finalConv, serverUpdatedAt))
            .catch((e) => {
              console.warn("[chat] cloud save (regenerate) failed:", e);
              markCloudSyncPending(finalConv);
            });
          void maybeTitle(finalConv, result.title);
        }
      } catch (e) {
        const wasStopped = e instanceof DOMException && e.name === "AbortError";
        if (wasStopped || streamedParts.length > 0) {
          if (!wasStopped) {
            if (e instanceof ChatRequestError) handleChatRequestError(e);
            else setError(t("agent.errorGeneric", "Something went wrong. Please try again."));
          }
          // User clicked stop  -  keep whatever text streamed in as the new
          // variant, exactly like aborting a normal send.
          const currentContent = working.messages.find((m) => m.id === messageId)?.content ?? "";
          const finalVariants = nextVariants.map((v) =>
            v.id === newVariantId
              ? {
                  ...v,
                  content: currentContent,
                  parts: streamedParts,
                  timestamp: Date.now(),
                  interrupted: true,
                }
              : v,
          );
          const finalConv: Conversation = {
            ...working,
            messages: applyToMessage(latestMessages(), {
              variants: finalVariants,
              activeVariantIndex: newActiveIndex,
              interrupted: true,
            }),
            updatedAt: Date.now(),
          };
          publishConversation(finalConv);
          if (!isTemporary) {
            await persistConversation(uid, finalConv);
            void agentApi
              .saveConversation(finalConv)
              .then((serverUpdatedAt) => reconcileCloudTimestamp(finalConv, serverUpdatedAt))
              .catch((err) => {
                console.warn("[chat] cloud save (regenerate abort) failed:", err);
                markCloudSyncPending(finalConv);
              });
          }
          return;
        }
        shouldAdvance = false;
        console.error("[chat] regenerate failed:", e);
        if (e instanceof ChatRequestError) handleChatRequestError(e);
        else setError(t("agent.errorGeneric", "Something went wrong. Please try again."));

        // Roll back to whichever variant was showing before this attempt.
        const hadVariants = !!(target.variants && target.variants.length > 0);
        const revertIndex = target.activeVariantIndex ?? baseVariants.length - 1;
        const revertVariant = baseVariants[revertIndex] ?? baseVariants[0];
        const reverted: Conversation = {
          ...working,
          messages: applyToMessage(latestMessages(), {
            content: revertVariant?.content ?? target.content,
            timestamp: revertVariant?.timestamp ?? target.timestamp,
            skillId: revertVariant?.skillId,
            skillData: revertVariant?.skillData,
            skillArtifactId: revertVariant?.skillArtifactId,
            parts: revertVariant?.parts,
            variants: hadVariants ? target.variants : undefined,
            activeVariantIndex: hadVariants ? target.activeVariantIndex : undefined,
          }),
        };
        publishConversation(reverted);
        if (!isTemporary) await persistConversation(uid, reverted);
      } finally {
        setStreaming(false);
        streamingRef.current = false;
        setSearchingWeb(false);
        setRegeneratingMessageId(null);
        setRegeneratingPhase(null);
        if (shouldAdvance) advanceQueue();
      }
    },
    [
      uid,
      streaming,
      isTemporary,
      language,
      t,
      handleChatRequestError,
      publishConversation,
      advanceQueue,
      maybeTitle,
    ],
  );

  const selectVariant = useCallback(
    async (messageId: string, index: number) => {
      // Never let a nav click race the in-flight stream writing to the same message.
      if (regeneratingMessageId === messageId) return;
      const conv = activeConvRef.current;
      if (!conv) return;
      const msg = conv.messages.find((m) => m.id === messageId);
      if (!msg?.variants || index < 0 || index >= msg.variants.length) return;
      if (index === msg.activeVariantIndex) return;
      const variant = msg.variants[index];

      const updated: Conversation = {
        ...conv,
        messages: conv.messages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                content: variant.content,
                timestamp: variant.timestamp,
                skillId: variant.skillId,
                skillData: variant.skillData,
                skillArtifactId: variant.skillArtifactId,
                parts: variant.parts,
                citations: variant.citations,
                interrupted: variant.interrupted,
                responseMeta: variant.responseMeta,
                activeVariantIndex: index,
              }
            : m,
        ),
        updatedAt: Date.now(),
      };
      setActiveConversation(updated);
      if (isTemporary) {
        setTempConversation(updated);
        return;
      }
      if (!uid) return;
      await persistConversation(uid, updated);
      void agentApi
        .saveConversation(updated)
        .then((serverUpdatedAt) => reconcileCloudTimestamp(updated, serverUpdatedAt))
        .catch((e) => {
          console.warn("[chat] cloud save (variant switch) failed:", e);
          markCloudSyncPending(updated);
        });
    },
    [uid, isTemporary, regeneratingMessageId],
  );

  const editMessage = useCallback(
    async (messageId: string, newText: string, options?: SendOptions) => {
      const trimmed = newText.trim();
      if (!trimmed || streamingRef.current) return;
      if (!uid) return;
      const conv = activeConvRef.current;
      if (!conv) return;
      const msgIndex = conv.messages.findIndex((m) => m.id === messageId);
      const target = msgIndex >= 0 ? conv.messages[msgIndex] : null;
      if (!target || target.role !== "user") return;

      setError(null);
      setRateLimitedUntil(null);

      const modelId = options?.modelId ?? "default";
      const webSearch = options?.webSearch === true;
      // Not a guess from the toggle  -  see the matching comment in dispatchTurn.
      setSearchingWeb(false);

      // Everything currently after this message  -  the live continuation for
      // whichever branch is active right now (its response, and any further
      // turns, edits, or regenerates that happened since).
      const currentSuffix = conv.messages.slice(msgIndex + 1);

      // Seed branch history: the pre-edit [prompt, ...suffix] becomes branch
      // 0 the first time this message is ever edited. If branches already
      // exist, sync the currently active one from live state first  -  its
      // continuation may have changed since it was last shown, and that must
      // not be lost.
      const currentBranchIndex = target.activeBranchIndex ?? 0;
      const baseBranches: PromptBranch[] =
        target.promptBranches && target.promptBranches.length > 0
          ? target.promptBranches.map((b, i) =>
              i === currentBranchIndex ? { ...b, messages: currentSuffix } : b,
            )
          : [
              {
                id: uuid(),
                content: target.content,
                timestamp: target.timestamp,
                messages: currentSuffix,
              },
            ];

      const now = Date.now();
      const newAssistantMsg: ConversationMessage = {
        id: uuid(),
        role: "assistant",
        content: "",
        timestamp: now + 1,
      };
      const newBranch: PromptBranch = {
        id: uuid(),
        content: trimmed,
        timestamp: now,
        messages: [newAssistantMsg],
      };
      const nextBranches = [...baseBranches, newBranch];
      const newActiveBranchIndex = nextBranches.length - 1;

      const editedUserMsg: ConversationMessage = {
        ...target,
        content: trimmed,
        timestamp: now,
        promptBranches: nextBranches,
        activeBranchIndex: newActiveBranchIndex,
      };

      // Editing an earlier message replaces its LIVE continuation with a
      // fresh one  -  the old continuation isn't lost, it's exactly what was
      // just captured into the previous branch above.
      let working: Conversation = {
        ...conv,
        messages: [...conv.messages.slice(0, msgIndex), editedUserMsg, newAssistantMsg],
      };

      setActiveId(working.id);
      const latestMessages = () =>
        activeConvRef.current?.id === working.id
          ? activeConvRef.current.messages
          : working.messages;
      publishConversation(working);
      setStreaming(true);
      streamingRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;

      const historyForRequest = working.messages.slice(0, msgIndex + 1);

      if (!isTemporary) {
        await persistConversation(uid, working);
      }

      // See the matching comment in regenerate  -  extractActionMarkers needs
      // the raw, un-stripped text accumulated so far on every call.
      let rawText = "";
      let streamedParts: AgentResponsePart[] = [];

      let shouldAdvance = true;
      try {
        const memoryContext = computeMemoryContext(memoriesRef.current, editedUserMsg.content);

        controller.signal.throwIfAborted();
        const result = await agentApi.sendMessage({
          requestId: newAssistantMsg.id,
          memoryContext,
          conversationId: working.id,
          title: working.title,
          language,
          messages: historyForRequest,
          modelId,
          webSearch,
          includeConversationTitle:
            historyForRequest.filter((message) => message.role === "user").length === 1,
          signal: controller.signal,
          onTitle: (title) => {
            if (isTemporary) return;
            void maybeTitle(working, title).then((actualTitle) => {
              if (actualTitle) working = { ...working, title: actualTitle };
            });
          },
          onHeaders: ({ searched }) => setSearchingWeb(searched),
          onParts: (parts) => {
            streamedParts = parts;
            working = {
              ...working,
              messages: latestMessages().map((message) =>
                message.id === newAssistantMsg.id ? { ...message, parts } : message,
              ),
            };
            publishConversation(working);
          },
          onChunk: (delta) => {
            rawText += delta;
            const visible = rawText;

            working = {
              ...working,
              messages: latestMessages().map((m) =>
                m.id === newAssistantMsg.id ? { ...m, content: visible } : m,
              ),
            };
            publishConversation(working);
          },
        });

        const full = result.text;
        const skillFields = {
          ...resolveSkillFields(result.artifacts, result.parts),
          responseMeta: result.responseMeta,
        };
        if (result.artifacts.some((artifact) => artifact.skillId === "memory_save"))
          notifyMemoriesChanged();

        const finalAssistantMsg: ConversationMessage = {
          ...newAssistantMsg,
          content: full || "",
          timestamp: Date.now(),
          ...skillFields,
          citations: result.citations.length > 0 ? result.citations : undefined,
        };
        const finalBranches = nextBranches.map((b) =>
          b.id === newBranch.id ? { ...b, messages: [finalAssistantMsg] } : b,
        );

        const finalConv: Conversation = {
          ...working,
          messages: latestMessages().map((m) => {
            if (m.id === messageId) {
              return {
                ...m,
                promptBranches: finalBranches,
                activeBranchIndex: newActiveBranchIndex,
              };
            }
            if (m.id === newAssistantMsg.id) return finalAssistantMsg;
            return m;
          }),
          updatedAt: Date.now(),
        };
        publishConversation(finalConv);
        if (!isTemporary) {
          await persistConversation(uid, finalConv);
          void logMessageTiming(uid, {
            messageId: newAssistantMsg.id,
            promptSentAt: now,
            responseReceivedAt: Date.now(),
          });
          void agentApi
            .saveConversation(finalConv)
            .then((serverUpdatedAt) => reconcileCloudTimestamp(finalConv, serverUpdatedAt))
            .catch((e) => {
              console.warn("[chat] cloud save (edit) failed:", e);
              markCloudSyncPending(finalConv);
            });
          void maybeTitle(finalConv, result.title);
        }
      } catch (e) {
        const wasStopped = e instanceof DOMException && e.name === "AbortError";
        if (wasStopped || streamedParts.length > 0) {
          if (!wasStopped) {
            if (e instanceof ChatRequestError) handleChatRequestError(e);
            else setError(t("agent.errorGeneric", "Something went wrong. Please try again."));
          }
          // User clicked stop  -  keep whatever streamed in as this branch's
          // response, exactly like aborting a normal send.
          const currentContent =
            working.messages.find((m) => m.id === newAssistantMsg.id)?.content ?? "";
          const finalBranches = nextBranches.map((b) =>
            b.id === newBranch.id
              ? {
                  ...b,
                  messages: [
                    {
                      ...newAssistantMsg,
                      content: currentContent,
                      parts: streamedParts,
                      timestamp: Date.now(),
                      interrupted: true,
                    },
                  ],
                }
              : b,
          );
          const finalConv: Conversation = {
            ...working,
            messages: latestMessages().map((m) => {
              if (m.id === messageId) {
                return {
                  ...m,
                  promptBranches: finalBranches,
                  activeBranchIndex: newActiveBranchIndex,
                };
              }
              if (m.id === newAssistantMsg.id) {
                return {
                  ...m,
                  interrupted: true,
                };
              }
              return m;
            }),
            updatedAt: Date.now(),
          };
          publishConversation(finalConv);
          if (!isTemporary) {
            await persistConversation(uid, finalConv);
            void agentApi
              .saveConversation(finalConv)
              .then((serverUpdatedAt) => reconcileCloudTimestamp(finalConv, serverUpdatedAt))
              .catch((err) => {
                console.warn("[chat] cloud save (edit abort) failed:", err);
                markCloudSyncPending(finalConv);
              });
          }
          return;
        }
        shouldAdvance = false;
        console.error("[chat] edit failed:", e);
        if (e instanceof ChatRequestError) handleChatRequestError(e);
        else setError(t("agent.errorGeneric", "Something went wrong. Please try again."));

        const existingIds = new Set(conv.messages.map((message) => message.id));
        const reverted = {
          ...conv,
          messages: [
            ...conv.messages,
            ...latestMessages().filter((message) => message.queued && !existingIds.has(message.id)),
          ],
        };
        publishConversation(reverted);
        if (!isTemporary) await persistConversation(uid, reverted);
      } finally {
        setStreaming(false);
        streamingRef.current = false;
        setSearchingWeb(false);
        if (shouldAdvance) advanceQueue();
      }
    },
    [
      uid,
      streaming,
      isTemporary,
      language,
      t,
      maybeTitle,
      handleChatRequestError,
      publishConversation,
      advanceQueue,
    ],
  );

  const selectPromptBranch = useCallback(
    async (messageId: string, index: number) => {
      if (streamingRef.current) return;
      const conv = activeConvRef.current;
      if (!conv) return;
      const msgIndex = conv.messages.findIndex((m) => m.id === messageId);
      if (msgIndex === -1) return;
      const msg = conv.messages[msgIndex];
      if (!msg.promptBranches || index < 0 || index >= msg.promptBranches.length) return;
      const currentActiveIndex = msg.activeBranchIndex ?? 0;
      if (index === currentActiveIndex) return;

      // Snapshot the branch we're leaving from LIVE state first  -  its
      // continuation may have changed (edits/regenerates anywhere within it)
      // since it was last shown.
      const currentSuffix = conv.messages.slice(msgIndex + 1);
      const syncedBranches = msg.promptBranches.map((b, i) =>
        i === currentActiveIndex ? { ...b, messages: currentSuffix } : b,
      );
      const target = syncedBranches[index];

      const updated: Conversation = {
        ...conv,
        messages: [
          ...conv.messages.slice(0, msgIndex),
          {
            ...msg,
            content: target.content,
            timestamp: target.timestamp,
            promptBranches: syncedBranches,
            activeBranchIndex: index,
          },
          ...target.messages,
        ],
        updatedAt: Date.now(),
      };
      setActiveConversation(updated);
      if (isTemporary) {
        setTempConversation(updated);
        return;
      }
      if (!uid) return;
      await persistConversation(uid, updated);
      void agentApi
        .saveConversation(updated)
        .then((serverUpdatedAt) => reconcileCloudTimestamp(updated, serverUpdatedAt))
        .catch((e) => {
          console.warn("[chat] cloud save (branch switch) failed:", e);
          markCloudSyncPending(updated);
        });
    },
    [uid, isTemporary, streaming],
  );

  return {
    index,
    isChatIndexLoading,
    activeId,
    activeConversation,
    streaming,
    searchingWeb,
    regeneratingMessageId,
    regeneratingPhase,
    error,
    budgetModalOpen,
    closeBudgetModal,
    rateLimitedUntil,
    language,
    generatingTitleForId,
    isTemporary,
    temporaryConversation: tempConversation,
    queuedCount,
    startTemporaryChat,
    endTemporaryChat,
    newChat,
    selectConversation,
    conversationExists,
    send,
    removeQueuedMessage,
    regenerate,
    selectVariant,
    editMessage,
    selectPromptBranch,
    abort,
    retryLastMessage,
    remove,
    toggleStar,
    markUnread,
    rename,
  };
}
