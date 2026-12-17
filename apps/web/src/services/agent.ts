import type { ActionReceipt, AgentResponsePart, ModelPrice } from "@marsh002/core";
import {
  fallbackConversationTitle,
  isDefaultConversationTitle,
  normalizeConversationTitle,
} from "@marsh002/core";
import { getConversation } from "../lib/agentLocal";
import {
  finishResponseParts,
  reduceResponseParts,
  summarizeResponseTools,
} from "../lib/agentResponseParts";
import { createKeyedMutex } from "../lib/asyncMutex";
import { getImage, loadImage } from "../lib/images";
import { LOCAL_USER_ID } from "../lib/localUser";
import type {
  Conversation,
  ConversationMessage,
  ModelChoice,
  PastedContent,
  ProviderId,
  ResponseDebugMeta,
} from "../types/agent";

/** One image attachment as sent over the wire  -  compressed bytes only, never persisted. */
interface WireImage {
  id: string;
  name: string;
  mimeType: string;
  /** Base64-encoded bytes (no `data:` prefix). */
  data: string;
  sourceFileName?: string;
  sourceFileId?: string;
}

interface WireFile {
  id: string;
  name: string;
  mediaType: "text/plain";
  text: string;
}

/** Server-side message shape (no client id). */
interface WireMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  images?: WireImage[];
  files?: WireFile[];
}

/**
 * Bounded retry with backoff for the background cloud sync calls below
 * (`saveConversation`/`saveConversationMeta`). Both are fired fire-and-forget
 * after every turn/toggle, so a transient network blip that's never retried
 * can leave the server with, say, a metadata-only row for a conversation whose
 * content never actually made it up  -  which is exactly the gap that let a
 * later cross-device sync overwrite real local messages with an empty
 * payload (see mergeImport's guard in lib/agentLocal.ts). Only retries
 * network failures, 5xx, and bounded 429 backpressure. Auth and validation
 * failures return immediately.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retryDelaysMs: number[] = [500, 1500, 4000],
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let res: Response | undefined;
    let networkErr: unknown;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      networkErr = e;
    }

    const isLastAttempt = attempt === retryDelaysMs.length;
    const retryable = res === undefined || res.status >= 500 || res.status === 429;

    if (!retryable || isLastAttempt) {
      if (res) return res;
      throw networkErr;
    }

    const retryAfter = Number(res?.headers.get("Retry-After"));
    if (res?.status === 429 && retryAfter > 90) return res;
    const delay =
      res?.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(90_000, retryAfter * 1000)
        : retryDelaysMs[attempt];
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

/** Machine-readable failure codes returned by /api/chat (see api/chat.ts). */
export type ChatErrorCode =
  | "rate_limit"
  | "quota_exhausted"
  | "duplicate_request"
  | "request_uncertain"
  | "provider_error"
  | "provider_unfunded"
  | "provider_timeout"
  | "recovery_unavailable"
  | "response_interrupted"
  | "provider_not_configured"
  | "provider_key_rejected"
  | "provider_model_unknown"
  | "provider_unreachable"
  | "price_unknown"
  | "context_too_large";

/** Typed error carrying the server's reason so the UI can branch on it. */
export class ChatRequestError extends Error {
  code?: ChatErrorCode;
  /** Per-minute block: ms until a slot frees (for the inline countdown). */
  retryAfterMs?: number;
  /** Spending limit: epoch ms of the next reset. */
  resetAt?: number;
  status: number;

  constructor(status: number, body: unknown) {
    const b = (body || {}) as {
      code?: ChatErrorCode;
      retryAfterMs?: number;
      resetAt?: number;
      error?: string;
    };
    super(b.error || b.code || `Chat request failed (${status})`);
    this.name = "ChatRequestError";
    this.status = status;
    this.code = b.code;
    this.retryAfterMs =
      status === 429
        ? Math.max(1000, Number.isFinite(b.retryAfterMs) ? b.retryAfterMs! : 5000)
        : b.retryAfterMs;
    this.resetAt = b.resetAt;
  }
}

/**
 * Wraps one pasted/attached block with a marker the system prompt explains
 * (see AGENT_SYSTEM_PROMPT's "Attachments" section)  -  without this, the model
 * receives a bare blob of text with no signal that it's reference material
 * from a document rather than the user's own words, and can respond as
 * though the user typed/described it themselves (e.g. disclaiming "I
 * can't see files" about content it was, in fact, just handed in full).
 */
function wrapPastedContent(p: PastedContent): string {
  return p.sourceFileName
    ? `[Attached file: "${p.sourceFileName}"]\n${p.text}\n[End of file]`
    : `[Pasted content]\n${p.text}\n[End of pasted content]`;
}

/**
 * The model only ever sees `WireMessage.content`  -  so a message with pasted
 * content that's been kept out of the visible bubble still needs its full
 * text folded back in here, or the model would never actually receive it.
 */
function composeWireContent(m: ConversationMessage, includeFileContents: boolean): string {
  const recap = m.role === "assistant" ? summarizeResponseTools(m.parts) : "";
  const content = recap ? `${m.content}\n${recap}` : m.content;
  if (!m.pastedContents || m.pastedContents.length === 0) return content;
  const pastedText = m.pastedContents
    .filter((item) => includeFileContents || !item.sourceFileId)
    .map(wrapPastedContent)
    .join("\n\n");
  if (!pastedText) return content;
  return content ? `${content}\n\n${pastedText}` : pastedText;
}

/** The newest pictures of a chat are sent along, so the model can still see them on a follow-up. */
const MAX_WIRE_IMAGES = 10;
const MAX_WIRE_IMAGE_CHARACTERS = 7_500_000;

/** Loads the newest pictures that fit in one request, by id. */
async function loadWireImages(messages: ConversationMessage[]): Promise<Map<string, WireImage>> {
  const metas = messages.flatMap((message) => message.images ?? []).slice(-MAX_WIRE_IMAGES);
  await Promise.all(metas.map(({ id }) => loadImage(id)));
  const wire = new Map<string, WireImage>();
  let characters = 0;
  for (const { id, name, mimeType, sourceFileName, sourceFileId } of metas.reverse()) {
    const dataUrl = getImage(id);
    if (!dataUrl) continue;
    const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
    characters += data.length;
    if (characters > MAX_WIRE_IMAGE_CHARACTERS) break;
    wire.set(id, { id, name, mimeType, data, sourceFileName, sourceFileId });
  }
  return wire;
}

function toWireFiles(message: ConversationMessage): WireFile[] | undefined {
  const groups = new Map<string, WireFile>();
  for (const item of message.pastedContents ?? []) {
    if (!item.sourceFileId || !item.sourceFileName) continue;
    const existing = groups.get(item.sourceFileId);
    groups.set(item.sourceFileId, {
      id: item.sourceFileId,
      name: item.sourceFileName,
      mediaType: "text/plain",
      text: existing ? `${existing.text}\n\n${item.text}` : item.text,
    });
  }
  return groups.size > 0 ? [...groups.values()] : undefined;
}

function toWire(
  messages: ConversationMessage[],
  pictures: ReadonlyMap<string, WireImage>,
): WireMessage[] {
  const wire: WireMessage[] = [];
  for (const [index, m] of messages.entries()) {
    const isFinal = index === messages.length - 1;
    const images = (m.images ?? []).flatMap((image) => pictures.get(image.id) ?? []);
    // Say so when a picture is left out, so the model doesn't guess what it showed.
    const omitted = (m.images ?? [])
      .filter((image) => !pictures.has(image.id))
      .map((image) => `[Attached picture "${image.name}" is not included]`);
    const message: WireMessage = {
      role: m.role,
      content: [composeWireContent(m, !isFinal), ...omitted].filter(Boolean).join("\n"),
      timestamp: m.timestamp,
      images: images.length ? images : undefined,
      files: isFinal ? toWireFiles(m) : undefined,
    };
    if (message.role === "assistant" && !message.content.trim()) {
      message.content = "[No response text was recorded for this turn.]";
    }
    const previous = wire.at(-1);
    if (previous?.role === message.role) {
      if (message.role === "user") {
        // Failed or stopped turns can legitimately have no assistant reply.
        // Preserve the prompts and keep the latest user's intent separate.
        wire.push({
          role: "assistant",
          content: "[No response was completed for the preceding message.]",
          timestamp: message.timestamp,
        });
      } else {
        message.content = [previous.content, message.content].filter(Boolean).join("\n\n");
        wire.pop();
      }
    }
    if (!isFinal) {
      const maximumCharacters = 20_000;
      const maximumBytes = 48 * 1024;
      let content = message.content.slice(0, maximumCharacters);
      const encoder = new TextEncoder();
      while (encoder.encode(content).byteLength > maximumBytes)
        content = content.slice(0, Math.floor(content.length * 0.9));
      message.content = content;
    }
    wire.push(message);
  }
  const limits = { messages: 60, characters: 80_000, bytes: 192 * 1024 };
  const encoder = new TextEncoder();
  let selected = 0;
  let characters = 0;
  let bytes = 0;
  for (let index = wire.length - 1; index >= 0; index -= 1) {
    const message = wire[index];
    const fileBlocks = (message.files ?? [])
      .map((file) => `[Attached file: "${file.name}"]\n${file.text}\n[End of file]`)
      .join("\n\n");
    const combined = fileBlocks
      ? message.content
        ? `${message.content}\n\n${fileBlocks}`
        : fileBlocks
      : message.content;
    const nextCharacters = characters + combined.length;
    const nextBytes = bytes + encoder.encode(combined).byteLength;
    if (
      selected > 0 &&
      (selected >= limits.messages ||
        nextCharacters > limits.characters ||
        nextBytes > limits.bytes)
    ) {
      break;
    }
    selected += 1;
    characters = nextCharacters;
    bytes = nextBytes;
  }
  const bounded = wire.slice(Math.max(0, wire.length - selected));
  if (bounded.length > 1 && bounded[0]?.role === "assistant") bounded.shift();
  return bounded;
}

export interface SendMessageParams {
  /** Stable idempotency key for this exact generation attempt. */
  requestId: string;
  conversationId: string;
  title: string;
  language: string;
  /** Full history including the new user message as the last entry. */
  messages: ConversationMessage[];
  /** "default" follows the server configuration; a provider id picks that provider explicitly. */
  modelId: ModelChoice;
  /** Whether to enable live web search, always authorized server-side. */
  webSearch: boolean;
  /**
   * Compact block of relevant saved facts (see lib/memoryContext.ts's
   * computeMemoryContext), scored client-side against this turn's message so
   * the server never needs to read memories/{uid} on the per-message path at
   * all  -  the whole reason this lives here instead of being computed
   * server-side from a server read.
   */
  memoryContext?: string;
  /** Called with each streamed text delta. */
  onChunk: (delta: string) => void;
  onTitle?: (title: string) => void;
  onParts?: (parts: AgentResponsePart[]) => void;
  /** Called at stream start and when a tool starts. `searched` reflects an actual web-search call. */
  onHeaders?: (headers: { searched: boolean }) => void;
  signal?: AbortSignal;
  /** The same first response should also produce title metadata. */
  includeConversationTitle?: boolean;
}

export interface SendMessageResult {
  responseMeta?: ResponseDebugMeta;
  text: string;
  parts: AgentResponsePart[];
  artifacts: AgentArtifact[];
  citations: AgentCitation[];
  title?: string;
}

export interface AgentArtifact {
  id: string;
  skillId: string;
  data: Record<string, unknown>;
}

export interface AgentCitation {
  url: string;
  title?: string;
  startIndex?: number;
  endIndex?: number;
}

export interface AgentSessionPolicy {
  defaultProvider: ProviderId;
  /** The exact model the default provider will be asked for. */
  defaultModel: string;
  /** The price used for that model, in USD per million tokens, when one is known. */
  price: ModelPrice | null;
  priceKnown: boolean;
  /** Providers that have everything they need (an API key, or a base URL) to be picked. */
  availableProviders: ProviderId[];
  capabilities: {
    persistentMemory: boolean;
    webSearch: boolean;
    attachments: boolean;
  };
  usage: {
    usedBasisPoints: number;
    remainingBasisPoints: number;
    resetsAt: number;
    exhausted: boolean;
    /** Spend in the current period, in USD. */
    spentUsd: number;
    /** The configured spending limit for the period, or null when there is none. */
    limitUsd: number | null;
  };
}

type StreamEvent =
  | { type: "generation_finished" }
  | { type: "response_meta"; meta: ResponseDebugMeta }
  | { type: "start" }
  | { type: "text_delta"; text: string }
  | { type: "title"; title: string }
  | { type: "search_started" }
  | { type: "tool_preamble"; callId: string; text: string }
  | { type: "continuation_started"; callId: string }
  | { type: "tool_started"; callId: string; name: string }
  | {
      type: "tool_finished";
      callId: string;
      name: string;
      status: "complete" | "error";
      receipt?: ActionReceipt;
    }
  | { type: "artifact"; artifact: AgentArtifact; callId?: string }
  | ({ type: "citation" } & AgentCitation)
  | { type: "done" }
  | { type: "error"; code: string; retryable: boolean };

export async function fetchSessionPolicy(): Promise<AgentSessionPolicy> {
  const response = await fetch("/api/chat");
  if (!response.ok) throw new Error(`Policy request failed (${response.status})`);
  return (await response.json()) as AgentSessionPolicy;
}

export async function sendMessage(params: SendMessageParams): Promise<SendMessageResult> {
  const {
    requestId,
    conversationId,
    language,
    messages,
    modelId,
    webSearch,
    memoryContext,
    onChunk,
    onHeaders,
    onParts,
    signal,
    includeConversationTitle,
  } = params;
  signal?.throwIfAborted();
  const priorArtifacts: AgentArtifact[] = [];
  let artifactBytes = 0;
  for (const message of [...messages].reverse()) {
    for (const part of [...(message.parts ?? [])].reverse()) {
      if (
        part.type !== "tool" ||
        !part.artifact ||
        part.artifact.skillId !== "diagram" ||
        priorArtifacts.length >= 4
      )
        continue;
      const size = new TextEncoder().encode(JSON.stringify(part.artifact)).byteLength;
      if (artifactBytes + size > 64 * 1024) continue;
      artifactBytes += size;
      priorArtifacts.push(part.artifact);
    }
  }
  const pictures = await loadWireImages(messages);
  signal?.throwIfAborted();
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requestId,
      conversationId,
      language,
      messages: toWire(messages, pictures),
      ...(priorArtifacts.length ? { priorArtifacts } : {}),
      ...(modelId === "default" ? {} : { providerOverride: modelId }),
      webSearch,
      memoryContext,
      includeConversationTitle: includeConversationTitle === true,
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const body: unknown = await res.json().catch(() => ({}));
    const details = body && typeof body === "object" ? body : {};
    const retrySeconds = Number(res.headers.get("Retry-After"));
    throw new ChatRequestError(
      res.status,
      res.status === 429
        ? {
            ...details,
            code: "rate_limit",
            retryAfterMs:
              "retryAfterMs" in details
                ? details.retryAfterMs
                : Number.isFinite(retrySeconds) && retrySeconds > 0
                  ? retrySeconds * 1000
                  : 5000,
          }
        : body,
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  let buffer = "";
  let completed = false;
  let responseMeta: ResponseDebugMeta | undefined;
  let generatedTitle: string | undefined;
  let parts: AgentResponsePart[] = [];
  const artifacts: AgentArtifact[] = [];
  const citations: AgentCitation[] = [];
  const handleLine = (line: string) => {
    if (!line.trim()) return;
    let event: StreamEvent;
    try {
      event = JSON.parse(line) as StreamEvent;
    } catch {
      throw new Error("The server returned an invalid stream event.");
    }
    if (
      [
        "text_delta",
        "tool_preamble",
        "tool_started",
        "tool_finished",
        "artifact",
        "continuation_started",
        "generation_finished",
      ].includes(event.type)
    ) {
      parts = reduceResponseParts(parts, event as Parameters<typeof reduceResponseParts>[1]);
      onParts?.(parts);
    }
    if (event.type === "start") {
      onHeaders?.({ searched: false });
    } else if (event.type === "text_delta" || event.type === "tool_preamble") {
      const previous = full;
      full = parts
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n\n");
      const delta = full.startsWith(previous) ? full.slice(previous.length) : event.text;
      if (delta) onChunk(delta);
    } else if (event.type === "title") {
      generatedTitle = normalizeConversationTitle(event.title);
      if (generatedTitle) params.onTitle?.(generatedTitle);
    } else if (event.type === "search_started") {
      onHeaders?.({ searched: true });
    } else if (event.type === "artifact") {
      artifacts.push(event.artifact);
    } else if (event.type === "citation") {
      citations.push({
        url: event.url,
        ...(event.title ? { title: event.title } : {}),
        ...(event.startIndex !== undefined ? { startIndex: event.startIndex } : {}),
        ...(event.endIndex !== undefined ? { endIndex: event.endIndex } : {}),
      });
    } else if (event.type === "response_meta") {
      responseMeta = event.meta;
    } else if (event.type === "done") {
      completed = true;
    } else if (event.type === "error") {
      throw new ChatRequestError(502, { code: event.code, error: event.code });
    }
  };
  try {
    // eslint-disable-next-line no-constant-condition
    while (!completed) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        handleLine(line);
        if (completed) break;
      }
    }
    if (!completed) {
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);
    }
    if (!completed) throw new ChatRequestError(502, { code: "response_interrupted" });
  } finally {
    parts = finishResponseParts(parts);
    onParts?.(parts);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (includeConversationTitle && !generatedTitle) {
    generatedTitle = fallbackConversationTitle(
      messages.find((message) => message.role === "user")?.content ?? "",
    );
    params.onTitle?.(generatedTitle);
  }
  signal?.throwIfAborted();
  return {
    text: full,
    parts,
    responseMeta,
    artifacts,
    citations,
    title: generatedTitle,
  };
}

/**
 * Backs up a conversation to the server. Returns the SERVER's authoritative
 * `updatedAt` for this snapshot (see api/conversations.ts's "save" handler  -
 * it ignores whatever timestamp we send and stamps its own), not the one we
 * sent, so the caller can reconcile its local copy to the same clock every
 * other device's sync will also be compared against.
 */
const withCloudWriteLock = createKeyedMutex("agent-cloud-write");
const withCloudReadLock = createKeyedMutex("agent-cloud-read");
const pendingSaves = new Map<string, { conversation: Conversation; result: Promise<number> }>();
const historyLoads = new Map<string, Promise<SyncedConversation[]>>();

export async function saveConversation(conv: Conversation): Promise<number> {
  const owner = LOCAL_USER_ID;
  const key = `${owner}:${conv.id}`;
  const pending = pendingSaves.get(key);
  if (pending) {
    if (conv.updatedAt >= pending.conversation.updatedAt) pending.conversation = conv;
    return pending.result;
  }
  const entry = { conversation: conv, result: Promise.resolve(0) };
  entry.result = withCloudWriteLock(owner, async () => {
    pendingSaves.delete(key);
    const snapshot = entry.conversation;
    const latest = isDefaultConversationTitle(snapshot.title)
      ? await getConversation(owner, snapshot.id)
      : null;
    const title =
      latest && !isDefaultConversationTitle(latest.title) ? latest.title : snapshot.title;
    const res = await fetchWithRetry("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save",
        conversationId: snapshot.id,
        title,
        messages: snapshot.messages,
      }),
    });
    if (!res.ok) throw new Error(`Save request failed (${res.status})`);
    const data = (await res.json()) as { updatedAt?: number };
    return data.updatedAt ?? snapshot.updatedAt;
  });
  pendingSaves.set(key, entry);
  try {
    return await entry.result;
  } finally {
    if (pendingSaves.get(key) === entry) pendingSaves.delete(key);
  }
}

/**
 * Persists a star/rename/unread/delete change  -  a metadata-only server
 * append (see the server's conversationStore.ts), never a full
 * conversation resave. Only pass the field(s) that actually changed; the
 * rest are reconstructed server-side from whichever row last set them.
 */
export async function saveConversationMeta(params: {
  conversationId: string;
  title?: string;
  starred?: boolean;
  unread?: boolean;
  deleted?: boolean;
}): Promise<void> {
  const owner = LOCAL_USER_ID;
  await withCloudWriteLock(owner, async () => {
    const res = await fetchWithRetry("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "meta", ...params }),
    });
    if (!res.ok) throw new Error(`Meta save request failed (${res.status})`);
  });
}

interface WireConversation {
  conversationId: string;
  title: string;
  /** Already the full client shape  -  the server returns whatever it stored, id/variants and all. */
  messages: ConversationMessage[];
  updatedAt: number;
  starred?: boolean;
  unread?: boolean;
  /** Transient  -  signals mergeImport to remove this conversation locally, never stored on Conversation itself. */
  deleted?: boolean;
}

/** A synced conversation plus the transient `deleted` signal mergeImport needs but Conversation itself doesn't carry. */
export type SyncedConversation = Conversation & { deleted?: boolean };

/** Fetches all conversations from the server (sync path) as client Conversations. */
export async function fetchHistory(): Promise<SyncedConversation[]> {
  const owner = LOCAL_USER_ID;
  const existing = historyLoads.get(owner);
  if (existing) return existing;
  const load = withCloudReadLock(owner, () => loadHistory());
  historyLoads.set(owner, load);
  try {
    return await load;
  } finally {
    if (historyLoads.get(owner) === load) historyLoads.delete(owner);
  }
}

async function loadHistory(): Promise<SyncedConversation[]> {
  const conversations: WireConversation[] = [];
  let cursor: string | null = null;
  const seenCursors = new Set<string>();
  do {
    const endpoint: string = cursor
      ? `/api/conversations?cursor=${encodeURIComponent(cursor)}`
      : "/api/conversations";
    const res = await fetchWithRetry(endpoint, {});
    if (!res.ok) throw new Error(`History request failed (${res.status})`);
    const page = (await res.json()) as {
      conversations?: WireConversation[];
      nextCursor?: string | null;
    };
    conversations.push(...(page.conversations || []));
    cursor = page.nextCursor ?? null;
    if (cursor) {
      if (seenCursors.has(cursor)) throw new Error("Repeated history cursor");
      seenCursors.add(cursor);
    }
  } while (cursor);
  return conversations.map((c) => ({
    id: c.conversationId,
    title: c.title,
    messages: c.messages,
    createdAt: c.messages[0]?.timestamp ?? c.updatedAt,
    updatedAt: c.updatedAt,
    starred: !!c.starred,
    unread: !!c.unread,
    deleted: !!c.deleted,
  }));
}
