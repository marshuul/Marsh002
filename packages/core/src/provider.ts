/** The contract every model provider adapter implements. */

export type ChatRole = "system" | "user" | "assistant";

export interface ProviderMessage {
  role: ChatRole;
  content: string;
}

export interface ProviderRequest {
  model: string;
  messages: ProviderMessage[];
  maxOutputTokens?: number;
  temperature?: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export type StreamEvent =
  { type: "text"; delta: string } | { type: "usage"; usage: Usage } | { type: "done" };

export interface ProviderAdapter {
  /** Stable identifier, e.g. "anthropic" or "openai-compatible". */
  readonly id: string;
  /** Streams a completion. Throws {@link ProviderError} on failure. */
  stream(request: ProviderRequest, signal?: AbortSignal): AsyncIterable<StreamEvent>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
