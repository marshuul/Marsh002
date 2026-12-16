import { PROVIDER_IDS } from "@marsh002/core";
import { hasOnlyKeys, isRecord, validDocumentId } from "./apiProtection.js";
import type { StoredMessage } from "./types.js";

export const MAX_CONVERSATION_BYTES = 4 * 1024 * 1024;
export const MAX_HISTORY_RESPONSE_BYTES = 24 * 1024 * 1024;
const MODEL_CHOICES: ReadonlySet<string> = new Set(["default", ...PROVIDER_IDS]);
const MAX_MESSAGES = 5_000;
const MAX_TEXT = 65_536;
const MESSAGE_KEYS = [
  "responseMeta",
  "parts",
  "id",
  "role",
  "content",
  "timestamp",
  "skillId",
  "skillData",
  "skillArtifactId",
  "citations",
  "variants",
  "activeVariantIndex",
  "promptBranches",
  "activeBranchIndex",
  "pastedContents",
  "images",
  "interrupted",
  "queued",
  "queuedOptions",
];
const VARIANT_KEYS = MESSAGE_KEYS.filter(
  (key) =>
    ![
      "role",
      "variants",
      "activeVariantIndex",
      "promptBranches",
      "activeBranchIndex",
      "pastedContents",
      "images",
      "queued",
      "queuedOptions",
    ].includes(key),
).concat("modelId");

function boundedText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max;
}
function validTime(value: unknown): boolean {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 8_640_000_000_000_000
  );
}

/** Bound arbitrary skill JSON and nesting before persistence or rendering. */
export function boundedJson(value: unknown, depth = 0, budget = { nodes: 0 }): boolean {
  if (depth > 16 || ++budget.nodes > 15_000) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.length <= MAX_TEXT;
  if (Array.isArray(value))
    return value.length <= 1_000 && value.every((v) => boundedJson(v, depth + 1, budget));
  if (!isRecord(value) || Object.keys(value).length > 100) return false;
  return Object.entries(value).every(
    ([key, v]) =>
      key.length <= 128 &&
      !["__proto__", "prototype", "constructor"].includes(key) &&
      boundedJson(v, depth + 1, budget),
  );
}

/** A server tool's result note: short identifying text and a flat bag of facts. */
function validReceipt(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, [
      "actionId",
      "sourceRequestId",
      "callId",
      "kind",
      "verb",
      "status",
      "updatedAt",
      "summary",
      "data",
    ]) &&
    [value.actionId, value.sourceRequestId, value.kind, value.verb].every((field) =>
      boundedText(field, 256),
    ) &&
    (value.callId === undefined || boundedText(value.callId, 512)) &&
    (value.status === "succeeded" || value.status === "failed") &&
    validTime(value.updatedAt) &&
    boundedText(value.summary, 1_000) &&
    (value.data === undefined || boundedJson(value.data))
  );
}

function validReply(value: Record<string, unknown>): boolean {
  if (
    !validDocumentId(value.id) ||
    !boundedText(value.content, MAX_TEXT) ||
    !validTime(value.timestamp)
  )
    return false;
  for (const field of ["skillId", "skillArtifactId"]) {
    if (value[field] !== undefined && !validDocumentId(value[field])) return false;
  }
  if (
    value.parts !== undefined &&
    (!Array.isArray(value.parts) ||
      value.parts.length > 80 ||
      !value.parts.every((part) => {
        if (
          !isRecord(part) ||
          typeof part.id !== "string" ||
          !/^[A-Za-z0-9_:.-]{1,512}$/.test(part.id)
        )
          return false;
        if (part.type === "text")
          return hasOnlyKeys(part, ["id", "type", "text"]) && boundedText(part.text, MAX_TEXT);
        return (
          part.type === "tool" &&
          hasOnlyKeys(part, [
            "id",
            "type",
            "name",
            "status",
            "artifact",
            "receipt",
            "awaitingResponse",
          ]) &&
          (part.awaitingResponse === undefined || typeof part.awaitingResponse === "boolean") &&
          (part.receipt === undefined || validReceipt(part.receipt)) &&
          boundedText(part.name, 128) &&
          ["running", "complete", "error"].includes(String(part.status)) &&
          (part.artifact === undefined ||
            (isRecord(part.artifact) &&
              hasOnlyKeys(part.artifact, ["id", "skillId", "data"]) &&
              validDocumentId(part.artifact.id) &&
              validDocumentId(part.artifact.skillId) &&
              isRecord(part.artifact.data) &&
              boundedJson(part.artifact.data)))
        );
      }))
  )
    return false;
  if (value.responseMeta !== undefined && !boundedJson(value.responseMeta)) return false;
  if (value.skillData !== undefined && !boundedJson(value.skillData)) return false;
  for (const field of ["interrupted", "queued"]) {
    if (value[field] !== undefined && typeof value[field] !== "boolean") return false;
  }
  if (value.citations !== undefined) {
    if (
      !Array.isArray(value.citations) ||
      value.citations.length > 30 ||
      !value.citations.every((raw) => {
        if (
          !isRecord(raw) ||
          !hasOnlyKeys(raw, ["url", "title", "startIndex", "endIndex"]) ||
          !boundedText(raw.url, 2048)
        )
          return false;
        try {
          if (!["https:", "http:"].includes(new URL(raw.url).protocol)) return false;
        } catch {
          return false;
        }
        return (
          (raw.title === undefined || boundedText(raw.title, 512)) &&
          [raw.startIndex, raw.endIndex].every(
            (v) =>
              v === undefined ||
              (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= MAX_TEXT),
          )
        );
      })
    )
      return false;
  }
  return true;
}

function validIndex(value: unknown, items: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(items) &&
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value < items.length)
  );
}

export function validStoredMessages(value: unknown): value is StoredMessage[] {
  const budget = { messages: 0 };
  function messages(raw: unknown, depth: number): boolean {
    if (depth > 4 || !Array.isArray(raw) || raw.length > MAX_MESSAGES) return false;
    const ids = new Set<string>();
    return raw.every((message) => {
      if (
        ++budget.messages > MAX_MESSAGES ||
        !isRecord(message) ||
        !hasOnlyKeys(message, MESSAGE_KEYS) ||
        !validReply(message) ||
        (message.role !== "user" && message.role !== "assistant")
      )
        return false;
      if (ids.has(message.id as string)) return false;
      ids.add(message.id as string);
      if (
        message.variants !== undefined &&
        (!Array.isArray(message.variants) ||
          message.variants.length > 20 ||
          !message.variants.every(
            (v) =>
              isRecord(v) &&
              hasOnlyKeys(v, VARIANT_KEYS) &&
              validReply(v) &&
              typeof v.modelId === "string" &&
              MODEL_CHOICES.has(v.modelId),
          ))
      )
        return false;
      if (
        !validIndex(message.activeVariantIndex, message.variants) ||
        !validIndex(message.activeBranchIndex, message.promptBranches)
      )
        return false;
      if (
        message.promptBranches !== undefined &&
        (!Array.isArray(message.promptBranches) ||
          message.promptBranches.length > 20 ||
          !message.promptBranches.every(
            (b) =>
              isRecord(b) &&
              hasOnlyKeys(b, ["id", "content", "timestamp", "messages"]) &&
              validDocumentId(b.id) &&
              boundedText(b.content, MAX_TEXT) &&
              validTime(b.timestamp) &&
              messages(b.messages, depth + 1),
          ))
      )
        return false;
      if (
        message.images !== undefined &&
        (!Array.isArray(message.images) ||
          message.images.length > 10 ||
          !message.images.every(
            (v) =>
              isRecord(v) &&
              hasOnlyKeys(v, [
                "id",
                "name",
                "size",
                "mimeType",
                "sourceFileName",
                "sourceFileId",
              ]) &&
              validDocumentId(v.id) &&
              boundedText(v.name, 255) &&
              typeof v.size === "number" &&
              Number.isSafeInteger(v.size) &&
              v.size >= 0 &&
              typeof v.mimeType === "string" &&
              ["image/jpeg", "image/png", "image/webp"].includes(v.mimeType) &&
              (v.sourceFileName === undefined || boundedText(v.sourceFileName, 255)) &&
              (v.sourceFileId === undefined || validDocumentId(v.sourceFileId)),
          ))
      )
        return false;
      if (
        message.pastedContents !== undefined &&
        (!Array.isArray(message.pastedContents) ||
          message.pastedContents.length > 10 ||
          !message.pastedContents.every(
            (v) =>
              isRecord(v) &&
              hasOnlyKeys(v, [
                "id",
                "text",
                "charCount",
                "lineCount",
                "sourceFileName",
                "sourceFileId",
                "chargeable",
              ]) &&
              validDocumentId(v.id) &&
              boundedText(v.text, MAX_TEXT) &&
              typeof v.charCount === "number" &&
              Number.isSafeInteger(v.charCount) &&
              v.charCount >= 0 &&
              v.charCount <= MAX_TEXT &&
              typeof v.lineCount === "number" &&
              Number.isSafeInteger(v.lineCount) &&
              v.lineCount >= 0 &&
              v.lineCount <= MAX_TEXT + 1 &&
              (v.sourceFileName === undefined || boundedText(v.sourceFileName, 255)) &&
              (v.sourceFileId === undefined || validDocumentId(v.sourceFileId)) &&
              (v.chargeable === undefined || typeof v.chargeable === "boolean"),
          ))
      )
        return false;
      if (
        message.queuedOptions !== undefined &&
        (!isRecord(message.queuedOptions) ||
          !hasOnlyKeys(message.queuedOptions, ["modelId", "webSearch"]) ||
          typeof message.queuedOptions.modelId !== "string" ||
          !MODEL_CHOICES.has(message.queuedOptions.modelId) ||
          typeof message.queuedOptions.webSearch !== "boolean")
      )
        return false;
      return true;
    });
  }
  return messages(value, 0);
}

export function validConversationBody(
  value: unknown,
): value is Record<string, unknown> & { conversationId: string } {
  if (
    !isRecord(value) ||
    !validDocumentId(value.conversationId) ||
    (value.title !== undefined && !boundedText(value.title, 200))
  )
    return false;
  if (value.action === "save")
    return (
      hasOnlyKeys(value, ["action", "conversationId", "title", "messages"]) &&
      validStoredMessages(value.messages)
    );
  if (
    value.action !== "meta" ||
    !hasOnlyKeys(value, ["action", "conversationId", "title", "starred", "unread", "deleted"])
  )
    return false;
  const fields = ["title", "starred", "unread", "deleted"];
  return (
    fields.some((field) => value[field] !== undefined) &&
    fields
      .slice(1)
      .every((field) => value[field] === undefined || typeof value[field] === "boolean")
  );
}
