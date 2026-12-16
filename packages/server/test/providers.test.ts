import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AgentToolDefinition,
  NormalizedUsage,
  ProviderRequest,
} from "../src/api/_lib/agent/types.js";
import { anthropicProvider } from "../src/api/_lib/providers/anthropic.js";
import { openAiProvider } from "../src/api/_lib/providers/openai.js";
import { xaiProvider } from "../src/api/_lib/providers/xai.js";
import { setRuntime } from "../src/runtime.js";
import { collect, settingsWith, useRuntime } from "./helpers.js";

useRuntime(
  settingsWith({
    providers: { models: { anthropic: "", openai: "my-openai", xai: "my-xai", compatible: "" } },
  }),
  { OPENAI_API_KEY: "test", XAI_API_KEY: "test", ANTHROPIC_API_KEY: "test" },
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
