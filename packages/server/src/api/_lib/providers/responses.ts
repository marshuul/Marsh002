import { ConversationTitleStream } from "../agent/conversationTitle.js";
import { providerApiKey, providerModel } from "../agent/modelConfig.js";
import { calculateTokenCost, estimateMaximumCost, xaiTicksToCostUnits } from "../agent/pricing.js";
import { abortable } from "../agent/timing.js";
import type {
  AgentArtifactToolPresentation,
  AgentToolCall,
  NormalizedStreamEvent,
  NormalizedUsage,
  ProviderAdapter,
  ProviderExecution,
  ProviderRequest,
} from "../agent/types.js";
import { TERMINAL_ARTIFACT_TOOLS } from "../tools/registry.js";
import type { ChatMessage } from "../types.js";
import {
  numberValue,
  ProviderRequestError,
  parseSse,
  providerFailureCode,
  recordValue,
} from "./provider.js";

const MAX_WEB_SEARCH_CALLS = 3;
const DEFAULT_MAXIMUM_TOOL_ROUNDS = 3;
const DEFAULT_MAXIMUM_CUSTOM_TOOL_CALLS = 6;

function toInput(messages: ChatMessage[]): unknown[] {
  return messages.map((message) => ({
    role: message.role,
    content:
      message.images && message.images.length > 0
        ? [
            ...(message.content ? [{ type: "input_text", text: message.content }] : []),
            ...message.images.map((image) => ({
              type: "input_image",
              image_url: `data:${image.mimeType};base64,${image.data}`,
            })),
          ]
        : message.content,
  }));
}

export function emptyUsage(): NormalizedUsage {
  return {
    inputTokens: 0,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    imageInputTokens: 0,
    toolCalls: 0,
  };
}

function usageFrom(raw: unknown): NormalizedUsage {
  const usage = recordValue(raw);
  if (
    !usage ||
    !Number.isSafeInteger(usage.input_tokens) ||
    !Number.isSafeInteger(usage.output_tokens) ||
    Number(usage.input_tokens) < 0 ||
    Number(usage.output_tokens) < 0
  ) {
    throw new ProviderRequestError("Provider usage is missing or invalid.", true);
  }
  const inputDetails = recordValue(usage.input_tokens_details) ?? {};
  const outputDetails = recordValue(usage.output_tokens_details) ?? {};
  return {
    inputTokens: numberValue(usage.input_tokens),
    cachedInputTokens: numberValue(inputDetails.cached_tokens),
    cacheWriteTokens: numberValue(inputDetails.cache_write_tokens),
    outputTokens: numberValue(usage.output_tokens),
    reasoningTokens: numberValue(outputDetails.reasoning_tokens),
    imageInputTokens: 0,
    toolCalls: 0,
    ...(numberValue(usage.cost_in_usd_ticks) > 0
      ? { providerReportedCostUnits: xaiTicksToCostUnits(numberValue(usage.cost_in_usd_ticks)) }
      : {}),
  };
}

export function addUsage(total: NormalizedUsage, next: NormalizedUsage): void {
  total.inputTokens += next.inputTokens;
  total.cachedInputTokens += next.cachedInputTokens;
  total.cacheWriteTokens += next.cacheWriteTokens;
  total.outputTokens += next.outputTokens;
  total.reasoningTokens += next.reasoningTokens;
  total.imageInputTokens += next.imageInputTokens;
  total.toolCalls += next.toolCalls;
  if (next.providerReportedCostUnits !== undefined)
    total.providerReportedCostUnits =
      (total.providerReportedCostUnits ?? 0) + next.providerReportedCostUnits;
}

async function providerFetch(
  provider: "openai" | "xai",
  body: unknown,
  signal: AbortSignal,
): Promise<Response> {
  let apiKey: string;
  try {
    apiKey = providerApiKey(provider);
  } catch (error) {
    throw new ProviderRequestError(
      `${provider} configuration failed: ${error instanceof Error ? error.message : String(error)}`,
      false,
    );
  }
  try {
    const response = await fetch(
      provider === "openai"
        ? "https://api.openai.com/v1/responses"
        : "https://api.x.ai/v1/responses",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal,
      },
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderRequestError(
        `${provider} request failed (${response.status}): ${detail.slice(0, 500)}`,
        response.status >= 500,
        response.status,
        providerFailureCode(response.status, detail),
      );
    }
    return response;
  } catch (error) {
    if (error instanceof ProviderRequestError) throw error;
    throw new ProviderRequestError(
      `${provider} request failed: ${error instanceof Error ? error.message : String(error)}`,
      true,
    );
  }
}

function outputItems(payload: Record<string, unknown>): Record<string, unknown>[] {
  return Array.isArray(payload.output)
    ? payload.output.map(recordValue).filter((item): item is Record<string, unknown> => !!item)
    : [];
}

export function toolText(
  argumentsJson: unknown,
  field: keyof Omit<AgentArtifactToolPresentation, "continueResponse"> = "message",
): string | undefined {
  if (typeof argumentsJson !== "string") return undefined;
  try {
    const value = recordValue(JSON.parse(argumentsJson));
    const text = value?.[field];
    return typeof text === "string" && text.trim().length <= 500 ? text.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function finishesResponse(call: AgentToolCall): boolean {
  if (!TERMINAL_ARTIFACT_TOOLS.has(call.name)) return false;
  try {
    return recordValue(JSON.parse(call.argumentsJson))?.continueResponse === false;
  } catch {
    return false;
  }
}

function functionCalls(payload: Record<string, unknown>): AgentToolCall[] {
  const calls: AgentToolCall[] = [];
  for (const item of outputItems(payload)) {
    if (
      item.type === "function_call" &&
      typeof item.call_id === "string" &&
      typeof item.name === "string" &&
      typeof item.arguments === "string"
    ) {
      calls.push({ callId: item.call_id, name: item.name, argumentsJson: item.arguments });
    }
  }
  return calls;
}

function webSearchCount(payload: Record<string, unknown>): number {
  return outputItems(payload).filter((item) => item.type === "web_search_call").length;
}

function citationEvents(payload: Record<string, unknown>): NormalizedStreamEvent[] {
  const events: NormalizedStreamEvent[] = [];
  const seen = new Set<string>();
  for (const item of outputItems(payload)) {
    if (!Array.isArray(item.content)) continue;
    for (const contentValue of item.content) {
      const content = recordValue(contentValue);
      if (!content || !Array.isArray(content.annotations)) continue;
      for (const annotationValue of content.annotations) {
        const annotation = recordValue(annotationValue);
        if (!annotation || annotation.type !== "url_citation" || typeof annotation.url !== "string")
          continue;
        let citationUrl: string;
        try {
          const parsed = new URL(annotation.url);
          if (
            (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
            parsed.href.length > 2_048
          )
            continue;
          citationUrl = parsed.href;
        } catch {
          continue;
        }
        const key = `${citationUrl}:${numberValue(annotation.start_index)}:${numberValue(annotation.end_index)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        events.push({
          type: "citation",
          url: citationUrl,
          ...(typeof annotation.title === "string" ? { title: annotation.title } : {}),
          ...(typeof annotation.start_index === "number"
            ? { startIndex: annotation.start_index }
            : {}),
          ...(typeof annotation.end_index === "number" ? { endIndex: annotation.end_index } : {}),
        });
      }
    }
  }
  return events;
}

function ensureCompleted(payload: Record<string, unknown>): void {
  if (payload.status === "incomplete" || payload.status === "failed") {
    throw new ProviderRequestError(
      `Provider response ended with status ${String(payload.status)}.`,
      true,
    );
  }
}

export const MAX_TOOL_RESULT_BYTES = 4_096;
/** Searching past conversations returns real excerpts, so it gets more room than a small tool. */
export function toolResultByteBudget(tools: readonly { name: string }[] = []): number {
  return tools.some((tool) => tool.name === "search_chat_history") ? 16_384 : MAX_TOOL_RESULT_BYTES;
}
export function boundedToolOutput(output: Record<string, unknown>, byteBudget: number): string {
  const serialized = JSON.stringify({ ok: true, ...output });
  if (Buffer.byteLength(serialized, "utf8") <= byteBudget) return serialized;
  // Keep valid JSON and explicitly disclose truncation; never cut a JSON string mid-object.
  const status = {
    ok: output.ok !== false,
    truncated: true,
    ...(typeof output.error === "string" ? { error: output.error.slice(0, 40) } : {}),
  };
  let reference = serialized.slice(0, byteBudget);
  while (
    Buffer.byteLength(JSON.stringify({ ...status, reference }), "utf8") > byteBudget &&
    reference.length
  )
    reference = reference.slice(0, Math.floor(reference.length * 0.8));
  return JSON.stringify({ ...status, reference });
}

export function createResponsesProvider(provider: "openai" | "xai"): ProviderAdapter {
  return {
    provider,
    estimateMaximumCost,
    calculateActualCost: calculateTokenCost,
    async sendRequest(request: ProviderRequest, signal: AbortSignal): Promise<ProviderExecution> {
      let model: string;
      try {
        model = providerModel(provider);
      } catch (error) {
        throw new ProviderRequestError(
          `${provider} configuration failed: ${error instanceof Error ? error.message : String(error)}`,
          false,
        );
      }

      let outputRemaining = request.maximumOutputTokens;
      let { thinking } = request;
      let disableTools = false;
      let webAvailable = request.webSearch;
      const maximumRounds = Math.max(
        1,
        Math.min(request.maximumToolRounds ?? DEFAULT_MAXIMUM_TOOL_ROUNDS, 8),
      );
      const maximumCustomCalls = Math.max(
        0,
        Math.min(request.maximumToolCalls ?? DEFAULT_MAXIMUM_CUSTOM_TOOL_CALLS, 12),
      );
      let input = toInput(request.messages);
      const makeBody = () => {
        const configuration = request.getToolConfiguration?.();
        const customTools = configuration?.tools ?? request.tools ?? [];
        const roundTools = [
          ...(disableTools ? [] : customTools),
          ...(!disableTools && webAvailable ? [{ type: "web_search" }] : []),
        ];
        return {
          model,
          instructions: [request.systemInstruction, configuration?.additionalInstruction]
            .filter(Boolean)
            .join("\n"),
          input,
          max_output_tokens: Math.max(1, outputRemaining),
          ...(thinking ? { reasoning: { effort: thinking } } : {}),
          ...(request.cacheKey ? { prompt_cache_key: request.cacheKey } : {}),
          store: false,
          stream: true,
          ...(roundTools.length > 0
            ? {
                tools: roundTools,
                tool_choice: webAvailable ? (request.toolChoice ?? "auto") : "auto",
                parallel_tool_calls: false,
                max_tool_calls: webAvailable
                  ? Math.max(
                      1,
                      Math.min(MAX_WEB_SEARCH_CALLS, maximumCustomCalls + MAX_WEB_SEARCH_CALLS),
                    )
                  : Math.max(1, maximumCustomCalls),
              }
            : {}),
        };
      };

      const dispatch = async (dispatchSignal: AbortSignal): Promise<Response> => {
        dispatchSignal.throwIfAborted();
        await request.onProviderDispatch?.();
        dispatchSignal.throwIfAborted();
        try {
          return await providerFetch(provider, makeBody(), dispatchSignal);
        } catch (error) {
          // Not every model can think. It should still answer.
          const refused =
            thinking &&
            error instanceof ProviderRequestError &&
            error.providerStatus === 400 &&
            /reason|effort/i.test(error.message);
          if (!refused) throw error;
          thinking = undefined;
          return providerFetch(provider, makeBody(), dispatchSignal);
        }
      };
      const initialResponse = await dispatch(signal);
      const providerRequestId = initialResponse.headers.get("x-request-id") ?? undefined;

      async function* events(): AsyncGenerator<NormalizedStreamEvent> {
        const usage = emptyUsage();
        let customCallCount = 0;
        let resultByteBudget = toolResultByteBudget(request.tools);
        let resultBytesRemaining = resultByteBudget;
        let searchReported = false;
        let response = initialResponse;
        const startedCalls = new Set<string>();
        const introducedCalls = new Set<string>();
        const toolItemCalls = new Map<string, string>();
        const argumentBuffers = new Map<string, string>();
        const titleStream = request.includeConversationTitle
          ? new ConversationTitleStream()
          : undefined;
        let titleReported = false;
        const continuationAbort = new AbortController();
        const abortContinuation = () => continuationAbort.abort();
        if (signal.aborted) abortContinuation();
        signal.addEventListener("abort", abortContinuation, { once: true });

        try {
          for (let round = 0; round < maximumRounds; round++) {
            let payload: Record<string, unknown>;
            const observedWebCallIds = new Set<string>();
            {
              if (!response.body)
                throw new ProviderRequestError("Provider stream is missing.", true);
              let completed: Record<string, unknown> | undefined;
              let searchStarted = false;
              for await (const event of parseSse(response.body)) {
                if (
                  event.type === "response.function_call_arguments.delta" ||
                  event.type === "response.reasoning_text.delta" ||
                  event.type === "response.reasoning_summary_text.delta"
                ) {
                  if (
                    event.type === "response.function_call_arguments.delta" &&
                    typeof event.item_id === "string" &&
                    typeof event.delta === "string"
                  ) {
                    const buffer = (argumentBuffers.get(event.item_id) ?? "") + event.delta;
                    argumentBuffers.set(event.item_id, buffer);
                    const callId = toolItemCalls.get(event.item_id);
                    const match = /"message"\s*:\s*("(?:[^"\\]|\\.)*"|null)/.exec(buffer);
                    if (callId && match && !introducedCalls.has(callId)) {
                      let value: unknown;
                      try {
                        value = JSON.parse(match[1]);
                      } catch {
                        value = null;
                      }
                      if (
                        typeof value === "string" &&
                        value.trim().length > 0 &&
                        value.length <= 500
                      ) {
                        introducedCalls.add(callId);
                        yield { type: "tool_preamble", callId, text: value.trim() };
                      }
                    }
                  }
                  yield { type: "heartbeat" };
                } else if (
                  event.type === "response.output_text.delta" &&
                  typeof event.delta === "string"
                ) {
                  if (titleStream) {
                    for (const part of titleStream.push(event.delta)) {
                      if (part.type === "title") {
                        if (titleReported) continue;
                        titleReported = true;
                      }
                      yield part;
                    }
                  } else yield { type: "text_delta", text: event.delta };
                } else if (recordValue(event.item)?.type === "function_call") {
                  const item = recordValue(event.item);
                  if (
                    typeof item?.call_id === "string" &&
                    typeof item.name === "string" &&
                    !startedCalls.has(item.call_id)
                  ) {
                    if (typeof item.id === "string") toolItemCalls.set(item.id, item.call_id);
                    const preamble = toolText(item.arguments);
                    if (preamble) {
                      introducedCalls.add(item.call_id);
                      yield { type: "tool_preamble", callId: item.call_id, text: preamble };
                    }
                    startedCalls.add(item.call_id);
                    yield { type: "tool_started", callId: item.call_id, name: item.name };
                  }
                } else if (
                  (typeof event.type === "string" && event.type.includes("web_search_call")) ||
                  recordValue(event.item)?.type === "web_search_call"
                ) {
                  const item = recordValue(event.item);
                  const itemId =
                    typeof event.item_id === "string"
                      ? event.item_id
                      : typeof item?.id === "string"
                        ? item.id
                        : "web-search";
                  if (!observedWebCallIds.has(itemId))
                    yield {
                      type: "tool_started",
                      callId: `web:${round}:${itemId}`,
                      name: "web_search",
                    };
                  observedWebCallIds.add(itemId);
                  if (!searchStarted) {
                    searchStarted = true;
                    searchReported = true;
                    yield { type: "search_started" };
                  }
                } else if (
                  event.type === "response.completed" ||
                  event.type === "response.incomplete" ||
                  event.type === "response.failed"
                ) {
                  completed = recordValue(event.response) ?? undefined;
                  if (completed && event.type !== "response.completed") {
                    completed = {
                      ...completed,
                      status: event.type === "response.incomplete" ? "incomplete" : "failed",
                    };
                  }
                  // The terminal response already includes usage and complete calls.
                  // Do not wait for the provider to close its HTTP stream.
                  break;
                }
              }
              if (!completed)
                throw new ProviderRequestError(
                  "Provider stream ended without a terminal response.",
                  true,
                );
              payload = completed;
            }
            const roundUsage = usageFrom(payload.usage);
            roundUsage.toolCalls = Math.max(webSearchCount(payload), observedWebCallIds.size);
            if (roundUsage.toolCalls > 0) webAvailable = false;
            addUsage(usage, roundUsage);
            await request.onUsageCheckpoint?.({ ...usage });
            ensureCompleted(payload);
            if (usage.toolCalls > MAX_WEB_SEARCH_CALLS) {
              throw new ProviderRequestError("Provider exceeded the web-search call limit.", true);
            }
            if (titleStream) yield* titleStream.flush();
            for (const itemId of observedWebCallIds)
              yield {
                type: "tool_finished",
                callId: `web:${round}:${itemId}`,
                name: "web_search",
                status: "complete",
              };
            for (const citation of citationEvents(payload)) yield citation;
            outputRemaining -= roundUsage.outputTokens;
            if (roundUsage.toolCalls > 0 && !searchReported) {
              searchReported = true;
              yield { type: "search_started" };
            }
            const calls = functionCalls(payload);

            if (calls.length === 0) {
              yield { type: "usage", usage };
              return;
            }

            if (!request.executeTool)
              throw new ProviderRequestError(
                "Provider requested a tool without a server executor.",
                true,
              );
            if (customCallCount + calls.length > maximumCustomCalls) {
              throw new ProviderRequestError("Provider exceeded the custom tool call limit.", true);
            }
            if (round + 1 >= maximumRounds) {
              throw new ProviderRequestError("Provider exceeded the tool round limit.", true);
            }

            const outputs: unknown[] = [];
            let finishAfterTools = calls.every(finishesResponse);
            let continuation: Promise<{ response: Response } | { error: unknown }> | undefined;
            for (const [callIndex, call] of calls.entries()) {
              signal.throwIfAborted();
              customCallCount += 1;
              if (request.includeConversationTitle && !titleReported) {
                const title = toolText(call.argumentsJson, "conversationTitle");
                if (title && title.length <= 80) {
                  titleReported = true;
                  yield { type: "title", title };
                }
              }
              const preamble = toolText(call.argumentsJson);
              if (preamble && !introducedCalls.has(call.callId))
                yield { type: "tool_preamble", callId: call.callId, text: preamble };
              if (!startedCalls.has(call.callId))
                yield { type: "tool_started", callId: call.callId, name: call.name };
              const appendOutput = (value: Record<string, unknown>) => {
                const nextBudget = toolResultByteBudget(
                  request.getToolConfiguration?.().tools ?? request.tools,
                );
                if (nextBudget > resultByteBudget) {
                  resultBytesRemaining += nextBudget - resultByteBudget;
                  resultByteBudget = nextBudget;
                }
                const remainingCalls = maximumCustomCalls - customCallCount;
                const output = boundedToolOutput(
                  value,
                  resultBytesRemaining - remainingCalls * 192,
                );
                resultBytesRemaining -= Buffer.byteLength(output, "utf8");
                outputs.push({ type: "function_call_output", call_id: call.callId, output });
              };
              const resultEvents: NormalizedStreamEvent[] = [];
              try {
                const result = await abortable(request.executeTool(call), signal);
                if (result.modelOutput.ok === false || !result.artifacts?.length)
                  finishAfterTools = false;
                for (const item of result.artifacts ?? [])
                  resultEvents.push({ type: "artifact", artifact: item, callId: call.callId });
                resultEvents.push({
                  type: "tool_finished",
                  callId: call.callId,
                  name: call.name,
                  status: result.modelOutput.ok === false ? "error" : "complete",
                  ...(result.receipt ? { receipt: result.receipt } : {}),
                });
                const afterMessage =
                  TERMINAL_ARTIFACT_TOOLS.has(call.name) &&
                  result.modelOutput.ok !== false &&
                  result.artifacts?.length
                    ? toolText(call.argumentsJson, "afterMessage")
                    : undefined;
                if (afterMessage)
                  resultEvents.push({ type: "text_delta", text: `${afterMessage}\n\n` });
                appendOutput(result.modelOutput);
              } catch (error) {
                finishAfterTools = false;
                resultEvents.push({
                  type: "tool_finished",
                  callId: call.callId,
                  name: call.name,
                  status: "error",
                });
                if (error instanceof Error && error.name === "AgentToolValidationError") {
                  appendOutput({
                    ok: false,
                    error: "invalid_arguments",
                    message: error.message.slice(0, 300),
                  });
                } else {
                  if (signal.aborted || (error instanceof Error && error.name === "AbortError"))
                    throw error;
                  console.warn(
                    `[tool] ${call.name} failed`,
                    error instanceof Error ? error.name : "unknown",
                  );
                  appendOutput({
                    ok: false,
                    error: "tool_unavailable",
                    message:
                      "The tool could not complete. Do not claim success. Explain briefly or try another approach.",
                  });
                }
              }
              if (callIndex === calls.length - 1 && !finishAfterTools && outputRemaining > 0) {
                disableTools = round + 2 >= maximumRounds || customCallCount >= maximumCustomCalls;
                input = [...input, ...outputItems(payload), ...outputs];
                // Start the model while the API registers and delivers the UI.
                // Capture rejection immediately, even if the consumer stops here.
                continuation = dispatch(continuationAbort.signal).then(
                  (next) => ({ response: next }),
                  (error: unknown) => ({ error }),
                );
              }
              yield* resultEvents;
            }

            if (finishAfterTools) {
              yield { type: "usage", usage };
              return;
            }
            if (outputRemaining <= 0)
              throw new ProviderRequestError("The reply ran out of output budget.", true);
            if (!continuation)
              throw new ProviderRequestError("The tool continuation is missing.", true);
            yield { type: "continuation_started", callId: calls.at(-1)!.callId };
            const next = await continuation;
            if ("error" in next) throw next.error;
            response = next.response;
          }

          throw new ProviderRequestError("Provider tool loop terminated unexpectedly.", true);
        } finally {
          signal.removeEventListener("abort", abortContinuation);
          // Stop also cancels a prefetched continuation whose UI was never delivered.
          continuationAbort.abort();
        }
      }

      return { events: events(), providerRequestId };
    },
  };
}
