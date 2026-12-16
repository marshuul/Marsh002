import type { ChatStreamEvent, SendMessageInput } from "@marsh002/core";
import type { AppType } from "@marsh002/server/app";
import { hc } from "hono/client";

const TOKEN_KEY = "marsh002.accessToken";

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable: the token just won't persist */
  }
}

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

/** Typed JSON client. Types come straight from the server's route definitions. */
export const api = hc<AppType>("/", { headers: authHeaders }).api.v1;

/** POSTs to a streaming endpoint and yields server-sent events as they arrive. */
async function* streamRequest(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  if (signal) init.signal = signal;
  const res = await fetch(url, init);
  if (!res.ok || !res.body) {
    const reason =
      res.status === 429 ? "Rate limit reached. Try again in a moment." : "Request failed.";
    yield { type: "error", message: reason };
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) yield JSON.parse(data) as ChatStreamEvent;
      boundary = buffer.indexOf("\n\n");
    }
  }
}

/** Sends a message. Set `parentId` to an earlier message's parent to edit it as a new branch. */
export function sendMessage(
  conversationId: string,
  input: SendMessageInput,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  return streamRequest(`/api/v1/conversations/${conversationId}/messages`, input, signal);
}

/** Regenerates an assistant reply as a new sibling branch. */
export function regenerate(
  conversationId: string,
  messageId: string,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  return streamRequest(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/regenerate`,
    undefined,
    signal,
  );
}
