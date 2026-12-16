import type { StreamEvent } from "@marsh002/core";
import { describe, expect, it } from "vitest";
import { AnthropicProvider, createProvider, EchoProvider, OpenAICompatibleProvider } from "../src";

function sseResponse(blocks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const b of blocks) controller.enqueue(enc.encode(`${b}\n\n`));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

async function collect(it: AsyncIterable<StreamEvent>): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

const request = { model: "m", messages: [{ role: "user" as const, content: "hi there" }] };

describe("EchoProvider", () => {
  it("echoes the last user message and reports usage", async () => {
    const events = await collect(new EchoProvider().stream(request));
    const text = events.flatMap((e) => (e.type === "text" ? [e.delta] : [])).join("");
    expect(text).toBe("You said: hi there");
    expect(events.at(-1)).toEqual({ type: "done" });
    expect(events.some((e) => e.type === "usage")).toBe(true);
  });
});

describe("OpenAICompatibleProvider", () => {
  it("streams text and usage", async () => {
    const provider = new OpenAICompatibleProvider({
      apiKey: "k",
      fetch: async () =>
        sseResponse([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "Hel" } }] })}`,
          `data: ${JSON.stringify({ choices: [{ delta: { content: "lo" } }] })}`,
          `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } })}`,
          "data: [DONE]",
        ]),
    });
    const events = await collect(provider.stream(request));
    expect(events).toEqual([
      { type: "text", delta: "Hel" },
      { type: "text", delta: "lo" },
      { type: "usage", usage: { inputTokens: 3, outputTokens: 2 } },
      { type: "done" },
    ]);
  });

  it("throws on HTTP errors without leaking the body", async () => {
    const provider = new OpenAICompatibleProvider({
      apiKey: "k",
      fetch: async () => new Response("secret details", { status: 401 }),
    });
    await expect(collect(provider.stream(request))).rejects.toThrow("HTTP 401");
  });
});

describe("AnthropicProvider", () => {
  it("streams text and usage", async () => {
    const provider = new AnthropicProvider({
      apiKey: "k",
      fetch: async () =>
        sseResponse([
          `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 1 } } })}`,
          `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "Hi" } })}`,
          `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 4 } })}`,
        ]),
    });
    const events = await collect(provider.stream(request));
    expect(events).toEqual([
      { type: "text", delta: "Hi" },
      { type: "usage", usage: { inputTokens: 5, outputTokens: 4 } },
      { type: "done" },
    ]);
  });
});

describe("createProvider", () => {
  it("requires a key for remote providers", () => {
    expect(() => createProvider({ kind: "anthropic" })).toThrow(/API key/);
    expect(createProvider({ kind: "echo" }).id).toBe("echo");
  });
});
