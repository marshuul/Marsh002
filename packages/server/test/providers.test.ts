import { defaultSettings } from "@marsh002/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AgentToolDefinition,
  NormalizedUsage,
  ProviderRequest,
} from "../src/api/_lib/agent/types.js";
import { anthropicProvider } from "../src/api/_lib/providers/anthropic.js";
import { createCompatibleProvider } from "../src/api/_lib/providers/compatible.js";
import { openAiProvider } from "../src/api/_lib/providers/openai.js";
import { providerFailureCode } from "../src/api/_lib/providers/provider.js";
import { xaiProvider } from "../src/api/_lib/providers/xai.js";
import { setRuntime } from "../src/runtime.js";
import { collect, settingsWith, useRuntime } from "./helpers.js";

useRuntime(
  settingsWith({
    providers: {
      models: {
        ...defaultSettings.providers.models,
        openai: "my-openai",
        xai: "my-xai",
        gemini: "my-gemini",
        mistral: "my-mistral",
        ollama: "my-ollama",
      },
    },
  }),
  {
    GEMINI_API_KEY: "test-gemini",
    MISTRAL_API_KEY: "test",
    OPENAI_API_KEY: "test",
    XAI_API_KEY: "test",
    ANTHROPIC_API_KEY: "test",
  },
);
afterEach(() => vi.restoreAllMocks());

const diagram: AgentToolDefinition = {
  type: "function",
  name: "create_diagram",
  description: "Diagram",
  strict: true,
  parameters: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
};
const request: ProviderRequest = {
  messages: [{ role: "user", content: "Explain mitosis", timestamp: 1 }],
  systemInstruction: "You are a test assistant.",
  maximumOutputTokens: 500,
  webSearch: false,
  includeConversationTitle: true,
};
const signal = () => new AbortController().signal;

/** Answers each provider call with the next response and records what was sent. */
function mockFetch(...responses: (() => Response)[]) {
  const bodies: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    const next = responses[bodies.length - 1];
    if (!next) throw new Error("Unexpected extra provider call.");
    return next();
  });
  return bodies;
}

const sse = (events: object[]) =>
  new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
const completed = (response: object) => ({
  type: "response.completed",
  response: { status: "completed", output: [], ...response },
});

function claude(text: string, tool?: object, stop = tool ? "tool_use" : "end_turn"): Response {
  const events: { type: string; [key: string]: unknown }[] = [
    {
      type: "message_start",
      message: {
        id: "message",
        type: "message",
        role: "assistant",
        model: "test",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: 100,
          output_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 40,
        },
      },
    },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
  ];
  if (tool)
    events.push(
      {
        type: "content_block_start",
        index: 1,
        content_block: { type: "tool_use", id: "call", name: "create_diagram", input: {} },
      },
      {
        type: "content_block_delta",
        index: 1,
        delta: { type: "input_json_delta", partial_json: JSON.stringify(tool) },
      },
      { type: "content_block_stop", index: 1 },
    );
  events.push(
    {
      type: "message_delta",
      delta: { stop_reason: stop, stop_sequence: null },
      usage: { output_tokens: 20 },
    },
    { type: "message_stop" },
  );
  return new Response(
    events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

describe.each([
  ["OpenAI", openAiProvider, "my-openai"],
  ["xAI", xaiProvider, "my-xai"],
] as const)("%s", (_name, provider, model) => {
  it("returns title and answer from one request", async () => {
    const bodies = mockFetch(() =>
      sse([
        {
          type: "response.output_text.delta",
          delta: "<chat_title>Mitosis explained</chat_title>\nMitosis is cell division.",
        },
        completed({ usage: { input_tokens: 20, output_tokens: 12 } }),
      ]),
    );
    const events = await collect((await provider.sendRequest(request, signal())).events);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ model, stream: true });
    expect(events.map((event) => event.type)).toEqual(["title", "text_delta", "usage"]);
  });

  it("knows that a missing key was never charged", async () => {
    setRuntime(undefined);
    await expect(provider.sendRequest(request, signal())).rejects.toMatchObject({
      chargePossible: false,
    });
  });
});

it("OpenAI runs a tool call and continues the same response", async () => {
  const bodies = mockFetch(
    () =>
      sse([
        completed({
          output: [
            { type: "function_call", call_id: "call-1", name: "create_diagram", arguments: "{}" },
          ],
          usage: { input_tokens: 30, output_tokens: 5 },
        }),
      ]),
    () => sse([completed({ usage: { input_tokens: 35, output_tokens: 10 } })]),
  );
  const executed: string[] = [];
  const execution = await openAiProvider.sendRequest(
    {
      ...request,
      tools: [diagram],
      maximumToolRounds: 3,
      maximumToolCalls: 2,
      executeTool: async (call) => {
        executed.push(call.callId);
        return {
          modelOutput: { created: true },
          artifacts: [{ id: "artifact-1", skillId: "diagram", data: {} }],
        };
      },
    },
    signal(),
  );
  const events = await collect(execution.events);
  expect(executed).toEqual(["call-1"]);
  expect(bodies).toHaveLength(2);
  expect(events.map((event) => event.type)).toEqual([
    "tool_started",
    "artifact",
    "tool_finished",
    "continuation_started",
    "usage",
  ]);
  expect(events.at(-1)).toMatchObject({ usage: { inputTokens: 65, outputTokens: 15 } });
});

describe("a model that can't think", () => {
  const refuse = () =>
    Response.json({ error: { message: "reasoning effort is not supported" } }, { status: 400 });
  const asked = { ...request, includeConversationTitle: false, thinking: "high" as const };

  it.each([
    [
      "OpenAI",
      openAiProvider,
      () => sse([completed({ usage: { input_tokens: 1, output_tokens: 1 } })]),
    ],
    [
      "a compatible server",
      createCompatibleProvider("ollama"),
      () => sse([{ choices: [{ delta: { content: "Hi" }, finish_reason: "stop" }] }]),
    ],
    ["Claude", anthropicProvider, () => claude("Hi")],
  ])("%s is asked again without the level", async (_name, provider, answer) => {
    const bodies = mockFetch(refuse, answer);
    const { events } = await provider.sendRequest(asked, signal());
    expect((await collect(events)).at(-1)?.type).toBe("usage");
    expect(JSON.stringify(bodies[0])).toContain('"high"');
    expect(JSON.stringify(bodies[1])).not.toContain('"high"');
  });
});

describe("providers in the OpenAI format", () => {
  const piece = (delta: object, usage?: object, finish_reason?: string) => ({
    choices: [{ delta, finish_reason }],
    usage,
  });

  it("returns Gemini's signature with each call, and counts a repeated total once", async () => {
    const call = (id: string) => ({
      id,
      function: { name: "create_diagram", arguments: "{}" },
      extra_content: { google: { thought_signature: `signed-${id}` } },
    });
    const bodies = mockFetch(
      () =>
        sse([
          piece({ tool_calls: [call("a")] }, { prompt_tokens: 50, completion_tokens: 5 }),
          piece(
            { tool_calls: [call("b")] },
            { prompt_tokens: 50, completion_tokens: 9 },
            "tool_calls",
          ),
        ]),
      () => sse([piece({ content: "Done" }, { prompt_tokens: 60, completion_tokens: 1 }, "stop")]),
    );
    const execution = await createCompatibleProvider("gemini").sendRequest(
      {
        ...request,
        includeConversationTitle: false,
        tools: [diagram],
        executeTool: async () => ({ modelOutput: { created: true } }),
      },
      signal(),
    );
    const events = await collect(execution.events);
    expect(events.filter((event) => event.type === "tool_finished")).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ usage: { inputTokens: 110, outputTokens: 10 } });
    expect(JSON.stringify(bodies[1])).toContain("signed-a");
    expect(JSON.stringify(bodies[1])).toContain("signed-b");
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-gemini" });
  });

  it("uses Ollama's usual address without a key, and spares Mistral unknown fields", async () => {
    const answer = () => sse([piece({ content: "Hi" }, undefined, "stop")]);
    const bodies = mockFetch(answer, answer);
    await createCompatibleProvider("ollama").sendRequest(request, signal());
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe("http://127.0.0.1:11434/v1/chat/completions");
    expect(init?.headers).not.toHaveProperty("Authorization");
    expect(bodies[0]).toHaveProperty("stream_options");
    await createCompatibleProvider("mistral").sendRequest(request, signal());
    expect(bodies[1]).not.toHaveProperty("stream_options");
  });

  it("counts Gemini's hidden thinking as output", async () => {
    mockFetch(() =>
      sse([
        piece(
          { content: "Hi" },
          { prompt_tokens: 10, completion_tokens: 5, total_tokens: 45 },
          "stop",
        ),
      ]),
    );
    const { events } = await createCompatibleProvider("gemini").sendRequest(request, signal());
    expect((await collect(events)).at(-1)).toMatchObject({
      usage: { inputTokens: 10, outputTokens: 35, reasoningTokens: 30 },
    });
  });

  it("says when the server isn't running", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      createCompatibleProvider("ollama").sendRequest(request, signal()),
    ).rejects.toMatchObject({ failureCode: "provider_unreachable", chargePossible: false });
  });

  it.each([
    [401, '{"error":{"message":"Unauthorized"}}', "provider_key_rejected"],
    [
      400,
      '[{"error":{"message":"API key not valid. Please pass a valid API key."}}]',
      "provider_key_rejected",
    ],
    [404, '{"error":{"message":"model \\"x\\" not found"}}', "provider_model_unknown"],
    [402, "{}", "provider_unfunded"],
    [400, '{"error":{"message":"Something else"}}', undefined],
    [500, '{"error":{"message":"model not found"}}', undefined],
  ])("explains status %i %s", (status, body, code) => {
    expect(providerFailureCode(status, body)).toBe(code);
  });
});

describe("Anthropic", () => {
  it("uses Claude Opus 5.5 by default and fences every billable call", async () => {
    const order: string[] = [];
    let usage: NormalizedUsage | undefined;
    const bodies = mockFetch(
      () =>
        claude("<chat_title>Explaining a process</chat_title>Before", {
          code: "flowchart LR\n A-->B",
          message: "The diagram:",
          afterMessage: null,
          continueResponse: true,
        }),
      () => claude("After"),
    );
    const execution = await anthropicProvider.sendRequest(
      {
        ...request,
        tools: [diagram],
        maximumToolRounds: 4,
        onProviderDispatch: async () => {
          order.push("dispatch");
        },
        onUsageCheckpoint: async (next) => {
          order.push("checkpoint");
          usage = { ...next };
        },
        executeTool: async () => {
          order.push("tool");
          return {
            modelOutput: { created: true },
            artifacts: [{ id: "artifact", skillId: "diagram", data: {} }],
          };
        },
      },
      signal(),
    );
    const events = await collect(execution.events);
    expect(bodies.map((body) => body.model)).toEqual(["claude-opus-5-5", "claude-opus-5-5"]);
    // The output budget is shared by all rounds, not granted again to each one.
    expect(bodies.map((body) => body.max_tokens)).toEqual([500, 480]);
    expect(order).toEqual(["dispatch", "checkpoint", "tool", "dispatch", "checkpoint"]);
    expect(events).toContainEqual({ type: "title", title: "Explaining a process" });
    expect(usage).toMatchObject({ inputTokens: 280, cachedInputTokens: 80, outputTokens: 40 });
  });

  it("records the usage of a truncated reply and never runs its tools", async () => {
    mockFetch(() => claude("Partial answer", undefined, "max_tokens"));
    const onUsageCheckpoint = vi.fn(async () => undefined);
    const executeTool = vi.fn(async () => ({ modelOutput: {} }));
    const execution = await anthropicProvider.sendRequest(
      { ...request, onUsageCheckpoint, executeTool },
      signal(),
    );
    await expect(collect(execution.events)).rejects.toThrow(/interrupted/);
    expect(onUsageCheckpoint).toHaveBeenCalledTimes(1);
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("reports an empty balance as not charged, with a code the UI can explain", async () => {
    mockFetch(() =>
      Response.json(
        {
          type: "error",
          error: {
            type: "invalid_request_error",
            message: "Your credit balance is too low to access the Anthropic API.",
          },
        },
        { status: 400 },
      ),
    );
    const execution = await anthropicProvider.sendRequest(request, signal());
    await expect(collect(execution.events)).rejects.toMatchObject({
      failureCode: "provider_unfunded",
      chargePossible: false,
    });
  });
});
