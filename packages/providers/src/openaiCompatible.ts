import {
  type ProviderAdapter,
  ProviderError,
  type ProviderRequest,
  type StreamEvent,
} from "@marsh002/core";
import { parseSse } from "./sse";

export interface OpenAICompatibleOptions {
  apiKey: string;
  /** e.g. https://api.openai.com/v1 — also works for Ollama, OpenRouter, Groq, xAI... */
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface ChatChunk {
  choices?: { delta?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

export class OpenAICompatibleProvider implements ProviderAdapter {
  readonly id = "openai-compatible";
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAICompatibleOptions) {
    this.baseUrl = (options.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? fetch;
  }

  async *stream(request: ProviderRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.options.apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        stream: true,
        stream_options: { include_usage: true },
        ...(request.maxOutputTokens ? { max_tokens: request.maxOutputTokens } : {}),
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      }),
    };
    if (signal) init.signal = signal;
    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, init);
    if (!res.ok || !res.body) {
      throw new ProviderError(`Provider returned HTTP ${res.status}`, res.status);
    }

    let usage: { inputTokens: number; outputTokens: number } | null = null;
    for await (const msg of parseSse(res.body)) {
      if (msg.data === "[DONE]") break;
      let chunk: ChatChunk;
      try {
        chunk = JSON.parse(msg.data) as ChatChunk;
      } catch {
        continue;
      }
      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) yield { type: "text", delta };
      if (chunk.usage) {
        usage = {
          inputTokens: chunk.usage.prompt_tokens ?? 0,
          outputTokens: chunk.usage.completion_tokens ?? 0,
        };
      }
    }
    if (usage) yield { type: "usage", usage };
    yield { type: "done" };
  }
}
