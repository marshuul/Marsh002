import { imageSize } from "image-size";
import { boundedJson } from "../conversationValidation.js";
import type { ChatMessage, WireFile, WireImage } from "../types.js";
import type { AccountPolicy, AgentArtifact } from "./types.js";

const MAX_HTTP_BODY_BYTES = 11 * 1024 * 1024;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1568;
const MAX_IMAGE_PIXELS = 1568 * 1568;
/** New pictures plus the ones from earlier messages that the model should still see. */
const MAX_CONVERSATION_IMAGES = 10;
/** Upper bound for one picture at the largest accepted size. */
const CONSERVATIVE_IMAGE_TOKENS = 3_300;
const MAX_FILE_CHARACTERS = 16_000;
const MAX_FILE_BYTES = 48 * 1024;
const REQUEST_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BODY_KEYS = new Set([
  "requestId",
  "conversationId",
  "language",
  "messages",
  "providerOverride",
  "webSearch",
  "priorArtifacts",
  "memoryContext",
  "includeConversationTitle",
]);
const MESSAGE_KEYS = new Set(["role", "content", "timestamp", "images", "files"]);
const IMAGE_KEYS = new Set(["id", "name", "mimeType", "data", "sourceFileName", "sourceFileId"]);
const FILE_KEYS = new Set(["id", "name", "mediaType", "text"]);
const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface ValidatedChatRequest {
  requestId: string;
  conversationId: string;
  messages: ChatMessage[];
  webSearch: boolean;
  includeConversationTitle: boolean;
  priorArtifacts?: AgentArtifact[];
  memoryContext?: string;
  /** Every picture in the request, including earlier messages. */
  imageCount: number;
  conservativeMessageTokens: number;
  conservativeInputTokens: number;
}

export class RequestValidationError extends Error {
  constructor(
    readonly status: 400 | 413,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function utf8Bytes(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

function optionalBoundedString(value: unknown, maximumCharacters: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > maximumCharacters) {
    throw new RequestValidationError(400, "invalid_context", "Invalid context value.");
  }
  return value;
}

export function decodeImage(raw: unknown): WireImage {
  if (!isRecord(raw) || !hasOnlyKeys(raw, IMAGE_KEYS)) {
    throw new RequestValidationError(400, "invalid_image", "Invalid image attachment.");
  }
  const { id, name, mimeType, data, sourceFileName, sourceFileId } = raw;
  if (
    typeof id !== "string" ||
    id.length > 160 ||
    typeof name !== "string" ||
    name.length > 255 ||
    typeof mimeType !== "string" ||
    !IMAGE_MIME_TYPES.has(mimeType) ||
    typeof data !== "string" ||
    data.length === 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data) ||
    data.length % 4 !== 0 ||
    (sourceFileName !== undefined &&
      (typeof sourceFileName !== "string" || sourceFileName.length > 255)) ||
    (sourceFileId !== undefined && (typeof sourceFileId !== "string" || sourceFileId.length > 160))
  ) {
    throw new RequestValidationError(400, "invalid_image", "Invalid image attachment.");
  }
  const decoded = Buffer.from(data, "base64");
  if (decoded.length === 0 || decoded.length > MAX_IMAGE_BYTES) {
    throw new RequestValidationError(413, "image_too_large", "Image attachment is too large.");
  }
  const dimensions = imageSize(decoded);
  const expectedType = mimeType.slice("image/".length).replace("jpeg", "jpg");
  if (
    !dimensions.width ||
    !dimensions.height ||
    dimensions.type !== expectedType ||
    dimensions.width > MAX_IMAGE_DIMENSION ||
    dimensions.height > MAX_IMAGE_DIMENSION ||
    dimensions.width * dimensions.height > MAX_IMAGE_PIXELS
  ) {
    throw new RequestValidationError(400, "invalid_image", "Invalid image dimensions or type.");
  }
  return {
    id,
    name,
    mimeType,
    data,
    ...(typeof sourceFileName === "string" ? { sourceFileName } : {}),
    ...(typeof sourceFileId === "string" ? { sourceFileId } : {}),
  };
}

function decodeFile(raw: unknown): WireFile {
  if (!isRecord(raw) || !hasOnlyKeys(raw, FILE_KEYS)) {
    throw new RequestValidationError(400, "invalid_file", "Invalid file attachment.");
  }
  const { id, name, mediaType, text } = raw;
  if (
    typeof id !== "string" ||
    id.length > 160 ||
    typeof name !== "string" ||
    name.length > 255 ||
    mediaType !== "text/plain" ||
    typeof text !== "string" ||
    text.length === 0 ||
    text.includes("\0") ||
    text.length > MAX_FILE_CHARACTERS ||
    utf8Bytes(text) > MAX_FILE_BYTES
  ) {
    throw new RequestValidationError(
      413,
      "file_too_large",
      "Invalid or oversized file attachment.",
    );
  }
  return { id, name, mediaType, text };
}

export function validateChatRequest(raw: unknown, policy: AccountPolicy): ValidatedChatRequest {
  let serialized: string;
  try {
    serialized = JSON.stringify(raw);
  } catch {
    throw new RequestValidationError(400, "invalid_request", "Invalid JSON body.");
  }
  if (utf8Bytes(serialized) > MAX_HTTP_BODY_BYTES) {
    throw new RequestValidationError(413, "request_too_large", "Request body is too large.");
  }
  if (!isRecord(raw) || !hasOnlyKeys(raw, BODY_KEYS)) {
    throw new RequestValidationError(400, "invalid_request", "Unexpected request fields.");
  }
  const requestId = raw.requestId;
  const conversationId = raw.conversationId;
  if (typeof requestId !== "string" || !REQUEST_ID_PATTERN.test(requestId)) {
    throw new RequestValidationError(400, "invalid_request_id", "A valid requestId is required.");
  }
  if (
    typeof conversationId !== "string" ||
    conversationId.length === 0 ||
    conversationId.length > 160
  ) {
    throw new RequestValidationError(400, "invalid_conversation", "Invalid conversationId.");
  }
  if (
    raw.includeConversationTitle !== undefined &&
    typeof raw.includeConversationTitle !== "boolean"
  ) {
    throw new RequestValidationError(
      400,
      "invalid_title_request",
      "Invalid title metadata request.",
    );
  }
  if (
    !Array.isArray(raw.messages) ||
    raw.messages.length === 0 ||
    raw.messages.length > policy.requestLimits.maximumMessages
  ) {
    throw new RequestValidationError(413, "history_too_large", "Invalid conversation history.");
  }
  const rawMessages = raw.messages;

  let combinedCharacters = 0;
  let combinedBytes = 0;
  let newImageCount = 0;
  let imageCount = 0;
  const newFileIds = new Set<string>();
  const messages: ChatMessage[] = [];

  rawMessages.forEach((item, index) => {
    if (!isRecord(item) || !hasOnlyKeys(item, MESSAGE_KEYS)) {
      throw new RequestValidationError(400, "invalid_message", "Invalid chat message.");
    }
    const { role, content, timestamp } = item;
    if (
      (role !== "user" && role !== "assistant") ||
      typeof content !== "string" ||
      typeof timestamp !== "number" ||
      !Number.isFinite(timestamp)
    ) {
      throw new RequestValidationError(400, "invalid_message", "Invalid chat message.");
    }
    if (index > 0 && messages[index - 1]?.role === role) {
      throw new RequestValidationError(400, "invalid_roles", "Message roles must alternate.");
    }
    const messageBytes = utf8Bytes(content);
    if (
      content.length > policy.requestLimits.maximumMessageCharacters ||
      messageBytes > policy.requestLimits.maximumMessageBytes
    ) {
      throw new RequestValidationError(413, "message_too_large", "A message is too large.");
    }
    const isFinal = index === rawMessages.length - 1;
    const images =
      item.images === undefined
        ? []
        : Array.isArray(item.images)
          ? item.images.map(decodeImage)
          : (() => {
              throw new RequestValidationError(400, "invalid_image", "Invalid image list.");
            })();
    const files =
      item.files === undefined
        ? []
        : Array.isArray(item.files)
          ? item.files.map(decodeFile)
          : (() => {
              throw new RequestValidationError(400, "invalid_file", "Invalid file list.");
            })();
    imageCount += images.length;
    if ((images.length > 0 && role !== "user") || (!isFinal && files.length > 0)) {
      throw new RequestValidationError(
        400,
        "historical_attachment",
        "Files are allowed only on the final user message, and images only on user messages.",
      );
    }
    if (isFinal) {
      newImageCount = images.length;
      for (const file of files) newFileIds.add(file.id);
      images.forEach((image) => {
        if (image.sourceFileId) newFileIds.add(image.sourceFileId);
      });
    }
    const fileText = files
      .map((file) => `[Attached file: "${file.name}"]\n${file.text}\n[End of file]`)
      .join("\n\n");
    const finalContent = fileText ? (content ? `${content}\n\n${fileText}` : fileText) : content;
    combinedCharacters += finalContent.length;
    combinedBytes += utf8Bytes(finalContent);
    messages.push({
      role,
      content: finalContent,
      timestamp,
      ...(images.length > 0 ? { images } : {}),
    });
  });

  if (messages.at(-1)?.role !== "user") {
    throw new RequestValidationError(
      400,
      "invalid_roles",
      "The final message must be from the user.",
    );
  }
  if (raw.includeConversationTitle === true && messages.length !== 1) {
    throw new RequestValidationError(
      400,
      "invalid_title_request",
      "Title metadata is available only on the first conversation turn.",
    );
  }
  if (
    combinedCharacters > policy.requestLimits.maximumCombinedCharacters ||
    combinedBytes > policy.requestLimits.maximumCombinedBytes
  ) {
    throw new RequestValidationError(
      413,
      "history_too_large",
      "Conversation history is too large.",
    );
  }
  if (
    newImageCount > policy.requestLimits.maximumImagesPerRequest ||
    imageCount > MAX_CONVERSATION_IMAGES ||
    newFileIds.size > policy.requestLimits.maximumFilesPerRequest
  ) {
    throw new RequestValidationError(413, "too_many_attachments", "Too many attachments.");
  }
  const finalMessage = messages.at(-1);

  const webSearch = raw.webSearch === true;
  if (raw.webSearch !== undefined && typeof raw.webSearch !== "boolean") {
    throw new RequestValidationError(400, "invalid_web_search", "Invalid web-search value.");
  }

  if (!finalMessage?.content.trim() && newImageCount === 0) {
    throw new RequestValidationError(400, "empty_message", "The final message is empty.");
  }

  let priorArtifacts: AgentArtifact[] | undefined;
  if (raw.priorArtifacts !== undefined) {
    const artifacts = raw.priorArtifacts;
    if (
      !Array.isArray(artifacts) ||
      artifacts.length > 4 ||
      utf8Bytes(JSON.stringify(artifacts)) > 64 * 1024 ||
      !artifacts.every(
        (artifact) =>
          isRecord(artifact) &&
          hasOnlyKeys(artifact, new Set(["id", "skillId", "data"])) &&
          typeof artifact.id === "string" &&
          /^[a-zA-Z0-9_-]{1,160}$/.test(artifact.id) &&
          artifact.skillId === "diagram" &&
          isRecord(artifact.data) &&
          boundedJson(artifact.data),
      )
    ) {
      throw new RequestValidationError(400, "invalid_request", "Invalid artifact reference data.");
    }
    priorArtifacts = artifacts as AgentArtifact[];
  }
  const memoryContext = optionalBoundedString(raw.memoryContext, 2_000);
  const contextBytes =
    memoryContext === undefined ? 0 : utf8Bytes(JSON.stringify(memoryContext)) + 256;

  return {
    requestId,
    conversationId,
    messages,
    // The toggle is shared by every provider, so it is simply ignored where search is unavailable.
    webSearch: webSearch && policy.capabilities.webSearch,
    includeConversationTitle: raw.includeConversationTitle === true,
    priorArtifacts,
    memoryContext,
    imageCount,
    // One UTF-8 byte per token is deliberately conservative. Prompt bytes are
    // added after the server has assembled the final instruction.
    conservativeMessageTokens: combinedBytes,
    conservativeInputTokens: combinedBytes + contextBytes + imageCount * CONSERVATIVE_IMAGE_TOKENS,
  };
}
