import type { ProviderAdapter, ProviderRequest, StreamEvent } from "@marsh002/core";

/**
 * Offline demo provider: echoes the last user message. Lets the whole app run
 * (and be tested) without any API key or network access.
 */
export class EchoProvider implements ProviderAdapter {
  readonly id = "echo";

  async *stream(request: ProviderRequest): AsyncGenerator<StreamEvent> {
    const last = [...request.messages].reverse().find((m) => m.role === "user");
    const reply = `You said: ${last?.content ?? ""}`;
    for (const word of reply.split(/(\s+)/)) {
      if (word) yield { type: "text", delta: word };
    }
    const inputTokens = Math.ceil(request.messages.reduce((n, m) => n + m.content.length, 0) / 4);
    yield { type: "usage", usage: { inputTokens, outputTokens: Math.ceil(reply.length / 4) } };
    yield { type: "done" };
  }
}
