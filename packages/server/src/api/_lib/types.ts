import type { AgentResponsePart, ModelChoice } from "@marsh002/core";
/** Shared message/conversation shapes used by the server-side /api routes. */

export type ChatRole = "user" | "assistant";

/** Compressed image bytes for one attachment, forwarded to whichever provider handles the turn. Never persisted. */
export interface WireImage {
  id: string;
  name: string;
  mimeType: string;
  /** Base64-encoded bytes (no `data:` prefix). */
  data: string;
  sourceFileName?: string;
  sourceFileId?: string;
}

export interface WireFile {
  id: string;
  name: string;
  mediaType: "text/plain";
  text: string;
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** Epoch milliseconds. */
  timestamp: number;
  /** Images attached to this message, resent by the client from its session-only cache for as long as it still has them. */
  images?: WireImage[];
  /** Files on the newest user turn. Validation folds this text into content. */
  files?: WireFile[];
}

/** Metadata-only image record  -  mirrors the client's ImageAttachmentMeta. No pixel data ever reaches storage. */
export interface StoredImageMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  sourceFileName?: string;
  sourceFileId?: string;
}

export interface StoredResponseVariant {
  responseMeta?: unknown;
  id: string;
  content: string;
  timestamp: number;
  modelId: ModelChoice;
  skillId?: string;
  skillData?: unknown;
  skillArtifactId?: string;
  parts?: AgentResponsePart[];
  citations?: StoredCitation[];
}

export interface StoredCitation {
  url: string;
  title?: string;
  startIndex?: number;
  endIndex?: number;
}

export interface StoredPastedContent {
  id: string;
  text: string;
  charCount: number;
  lineCount: number;
  sourceFileName?: string;
  sourceFileId?: string;
  chargeable?: boolean;
}

export interface StoredPromptBranch {
  id: string;
  content: string;
  timestamp: number;
  /** Everything that followed this branch's prompt, exactly as it was last active. */
  messages: StoredMessage[];
}

/**
 * Full-fidelity message shape used only by the conversation storage layer
 * (SQLite backup via /api/conversations)  -  mirrors the client's
 * ConversationMessage exactly, id and all. Never sent to the LLM providers,
 * which use the minimal `ChatMessage` shape above instead.
 */
export interface StoredMessage {
  responseMeta?: unknown;
  id: string;
  role: ChatRole;
  content: string;
  /** Epoch milliseconds. */
  timestamp: number;
  skillId?: string;
  skillData?: unknown;
  skillArtifactId?: string;
  parts?: AgentResponsePart[];
  citations?: StoredCitation[];
  variants?: StoredResponseVariant[];
  activeVariantIndex?: number;
  promptBranches?: StoredPromptBranch[];
  activeBranchIndex?: number;
  pastedContents?: StoredPastedContent[];
  images?: StoredImageMeta[];
}

export interface ConversationRecord {
  conversationId: string;
  title: string;
  messages: StoredMessage[];
  /** Epoch milliseconds of last content (message) activity. Star/rename/unread never bump this. */
  updatedAt: number;
  starred?: boolean;
  unread?: boolean;
  /**
   * Transient signal from the latest metadata row  -  never itself persisted
   * back into the server as conversation state, only read by the client to
   * decide whether to remove this conversation locally (see mergeImport).
   */
  deleted?: boolean;
}

/** One metadata-only change (star/unread/rename/delete)  -  never carries message content. */
export interface ConversationMetaPatch {
  conversationId: string;
  title?: string;
  starred?: boolean;
  unread?: boolean;
  deleted?: boolean;
}
