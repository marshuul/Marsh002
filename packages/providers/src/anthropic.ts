import {
  type ProviderAdapter,
  ProviderError,
  type ProviderRequest,
  type StreamEvent,
} from "@marsh002/core";
import { parseSse } from "./sse";

export interface AnthropicOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface AnthropicEvent {
  type?: string;
  delta?: { type?: string; text?: string };
  message?: { usage?: { input_tokens?: number; output_tokens?: number } };
  usage?: { output_tokens?: number };
  error?: { message?: string };
}

export class AnthropicProvider implements ProviderAdapter {
  readonly id = "anthropic";
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: AnthropicOptions) {
    this.baseUrl = (options.baseUrl ?? "https://api.anthropic.com").replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? fetch;
  }

  async *stream(request: ProviderRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const system = request.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const messages = request.messages.filter((m) => m.role !== "system");
    const init: RequestInit = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.options.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: request.maxOutputTokens ?? 4096,
        stream: true,
        ...(system ? { system } : {}),
        messages,
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      }),
    };
    if (signal) init.signal = signal;
    const res = await this.fetchImpl(`${this.baseUrl}/v1/messages`, init);
    if (!res.ok || !res.body) {
      throw new ProviderError(`Provider returned HTTP ${res.status}`, res.status);
    }

    let inputTokens = 0;
    let outputTokens = 0;
    for await (const msg of parseSse(res.body)) {
      let ev: AnthropicEvent;
      try {
        ev = JSON.parse(msg.data) as AnthropicEvent;
      } catch {
        continue;
      }
      if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
        yield { type: "text", delta: ev.delta.text };
      } else if (ev.type === "message_start") {
        inputTokens = ev.message?.usage?.input_tokens ?? 0;
        outputTokens = ev.message?.usage?.output_tokens ?? 0;
      } else if (ev.type === "message_delta") {
        outputTokens = ev.usage?.output_tokens ?? outputTokens;
      } else if (ev.type === "error") {
        throw new ProviderError(ev.error?.message ?? "Provider stream error");
      }
    }
    yield { type: "usage", usage: { inputTokens, outputTokens } };
    yield { type: "done" };
  }
}
