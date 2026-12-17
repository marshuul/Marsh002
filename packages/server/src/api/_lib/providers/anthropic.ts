import Anthropic from "@anthropic-ai/sdk";
import { ConversationTitleStream } from "../agent/conversationTitle.js";
import { providerApiKey, providerModel } from "../agent/modelConfig.js";
import { calculateTokenCost, estimateMaximumCost } from "../agent/pricing.js";
import { abortable } from "../agent/timing.js";
import type {
  AgentToolCall,
  NormalizedStreamEvent,
  ProviderAdapter,
  ProviderRequest,
} from "../agent/types.js";
import { TERMINAL_ARTIFACT_TOOLS } from "../tools/registry.js";
import type { ChatMessage } from "../types.js";
import { ProviderRequestError, providerFailureCode } from "./provider.js";
import {
  boundedToolOutput,
  emptyUsage,
  finishesResponse,
  toolResultByteBudget,
  toolText,
} from "./responses.js";

function messagesForProvider(messages: ChatMessage[]): Anthropic.MessageParam[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.images?.length
      ? [
          ...message.images.map(
            (image): Anthropic.ImageBlockParam => ({
              type: "image",
              source: {
                type: "base64",
                media_type: image.mimeType as Anthropic.Base64ImageSource["media_type"],
                data: image.data,
              },
            }),
          ),
          ...(message.content ? [{ type: "text" as const, text: message.content }] : []),
        ]
      : message.content,
  }));
}

/** The same ordered native-tool protocol as the Responses adapter, over the Messages API. */
export const anthropicProvider: ProviderAdapter = {
  provider: "anthropic",
  estimateMaximumCost,
  calculateActualCost: calculateTokenCost,
  async sendRequest(request: ProviderRequest, signal: AbortSignal) {
    let client: Anthropic;
    let model: string;
    try {
      client = new Anthropic({ apiKey: providerApiKey("anthropic"), maxRetries: 0 });
      model = providerModel("anthropic");
    } catch (error) {
      throw new ProviderRequestError(
        error instanceof Error ? error.message : "Anthropic configuration failed.",
        false,
      );
    }
    const messages = messagesForProvider(request.messages);
    const maximumRounds = Math.max(1, Math.min(request.maximumToolRounds ?? 4, 8));
    const maximumCalls = Math.max(0, Math.min(request.maximumToolCalls ?? 6, 12));
    let outputRemaining = request.maximumOutputTokens;
    let { thinking } = request;
    let callsUsed = 0;
    let resultByteBudget = toolResultByteBudget(request.tools);
    let resultBytesRemaining = resultByteBudget;
    const usage = emptyUsage();
    const titleStream = request.includeConversationTitle
      ? new ConversationTitleStream()
      : undefined;
    const introduced = new Set<string>();
    let titleReported = false;

    async function* events(): AsyncGenerator<NormalizedStreamEvent> {
      try {
        for (let round = 0; round < maximumRounds; round += 1) {
          signal.throwIfAborted();
          const configuration = request.getToolConfiguration?.();
          const tools: Anthropic.ToolUnion[] = [];
          if (round + 1 < maximumRounds && callsUsed < maximumCalls) {
            for (const tool of configuration?.tools ?? request.tools ?? [])
              tools.push({
                name: tool.name,
                description: tool.description,
                input_schema: tool.parameters as Anthropic.Tool.InputSchema,
              });
          }
          if (request.webSearch && usage.toolCalls < 3)
            tools.push({
              type: "web_search_20260209",
              name: "web_search",
              max_uses: 3 - usage.toolCalls,
            });
          await request.onProviderDispatch?.();
          signal.throwIfAborted();
          const open = () =>
            client.messages.stream(
              {
                model,
                max_tokens: Math.max(1, outputRemaining),
                system: [request.systemInstruction, configuration?.additionalInstruction]
                  .filter(Boolean)
                  .join("\n"),
                messages,
                ...(tools.length ? { tools } : {}),
                ...(thinking ? { output_config: { effort: thinking } } : {}),
              },
              { signal },
            );
          let stream = open();
          if (thinking) {
            try {
              await stream.withResponse();
            } catch (error) {
              // Not every Claude model takes a thinking level. It should still answer.
              if (!(error instanceof Anthropic.BadRequestError) || !/effort/i.test(error.message))
                throw error;
              thinking = undefined;
              stream = open();
            }
          }
          const startedCalls = new Map<number, { id: string; name: string; arguments: string }>();
          for await (const event of stream) {
            signal.throwIfAborted();
            if (event.type !== "content_block_delta" || event.delta.type !== "text_delta")
              yield { type: "heartbeat" };
            if (event.type === "content_block_start") {
              const block = event.content_block;
              if (block.type === "tool_use") {
                startedCalls.set(event.index, { id: block.id, name: block.name, arguments: "" });
                yield { type: "tool_started", callId: block.id, name: block.name };
              } else if (block.type === "server_tool_use" && block.name === "web_search") {
                yield { type: "search_started" };
                yield { type: "tool_started", callId: block.id, name: "web_search" };
              } else if (block.type === "web_search_tool_result") {
                yield {
                  type: "tool_finished",
                  callId: block.tool_use_id,
                  name: "web_search",
                  status: Array.isArray(block.content) ? "complete" : "error",
                };
              }
            }
            if (event.type !== "content_block_delta") continue;
            if (event.delta.type === "text_delta") {
              const normalized = titleStream?.push(event.delta.text) ?? [
                { type: "text_delta" as const, text: event.delta.text },
              ];
              for (const item of normalized) {
                if (item.type === "title") titleReported = true;
                yield item;
              }
            } else if (event.delta.type === "input_json_delta") {
              const call = startedCalls.get(event.index);
              if (!call) continue;
              call.arguments += event.delta.partial_json;
              if (Buffer.byteLength(call.arguments, "utf8") > 64 * 1024)
                throw new ProviderRequestError("Tool arguments exceeded their limit.", true);
              const match = /"message"\s*:\s*("(?:[^"\\]|\\.)*"|null)/.exec(call.arguments);
              if (match && !introduced.has(call.id)) {
                let text: unknown;
                try {
                  text = JSON.parse(match[1]);
                } catch {
                  text = null;
                }
                if (typeof text === "string" && text.trim() && text.length <= 500) {
                  introduced.add(call.id);
                  yield { type: "tool_preamble", callId: call.id, text: text.trim() };
                }
              }
            } else if (
              event.delta.type === "citations_delta" &&
              event.delta.citation.type === "web_search_result_location"
            ) {
              const citation = event.delta.citation;
              try {
                const url = new URL(citation.url);
                if (["http:", "https:"].includes(url.protocol))
                  yield { type: "citation", url: url.href, title: citation.title ?? undefined };
              } catch {
                /* Discard malformed citation URLs. */
              }
            }
          }
          const final = await stream.finalMessage();
          const nextUsage = final.usage;
          const cached = nextUsage.cache_read_input_tokens ?? 0;
          const cacheWrite = nextUsage.cache_creation_input_tokens ?? 0;
          usage.inputTokens += nextUsage.input_tokens + cached + cacheWrite;
          usage.cachedInputTokens += cached;
          usage.cacheWriteTokens += cacheWrite;
          usage.outputTokens += nextUsage.output_tokens;
          usage.reasoningTokens += nextUsage.output_tokens_details?.thinking_tokens ?? 0;
          usage.toolCalls += nextUsage.server_tool_use?.web_search_requests ?? 0;
          await request.onUsageCheckpoint?.({ ...usage });
          if (titleStream) yield* titleStream.flush();
          outputRemaining -= nextUsage.output_tokens;
          if (final.stop_reason === "max_tokens" || final.stop_reason === "refusal")
            throw new ProviderRequestError("Anthropic response was interrupted.", true);
          const calls: AgentToolCall[] = final.content
            .filter((block): block is Anthropic.ToolUseBlock => block.type === "tool_use")
            .map((block) => ({
              callId: block.id,
              name: block.name,
              argumentsJson: JSON.stringify(block.input),
            }));
          if (!calls.length && final.stop_reason !== "pause_turn") {
            yield { type: "usage", usage };
            return;
          }
          if (callsUsed + calls.length > maximumCalls || round + 1 >= maximumRounds)
            throw new ProviderRequestError("Provider exceeded its tool limit.", true);
          messages.push({ role: "assistant", content: final.content });
          const results: Anthropic.ToolResultBlockParam[] = [];
          let finish = calls.length > 0 && calls.every(finishesResponse);
          for (const call of calls) {
            signal.throwIfAborted();
            callsUsed += 1;
            if (request.includeConversationTitle && !titleReported) {
              const title = toolText(call.argumentsJson, "conversationTitle");
              if (title && title.length <= 80) {
                titleReported = true;
                yield { type: "title", title };
              }
            }
            const preamble = toolText(call.argumentsJson);
            if (preamble && !introduced.has(call.callId))
              yield { type: "tool_preamble", callId: call.callId, text: preamble };
            try {
              if (!request.executeTool) throw new Error("Tool executor unavailable.");
              const result = await abortable(request.executeTool(call), signal);
              if (result.modelOutput.ok === false || !result.artifacts?.length) finish = false;
              for (const artifact of result.artifacts ?? [])
                yield { type: "artifact", artifact, callId: call.callId };
              yield {
                type: "tool_finished",
                callId: call.callId,
                name: call.name,
                status: result.modelOutput.ok === false ? "error" : "complete",
                ...(result.receipt ? { receipt: result.receipt } : {}),
              };
              const after =
                TERMINAL_ARTIFACT_TOOLS.has(call.name) &&
                result.modelOutput.ok !== false &&
                result.artifacts?.length
                  ? toolText(call.argumentsJson, "afterMessage")
                  : undefined;
              if (after) yield { type: "text_delta", text: `${after}\n\n` };
              const nextBudget = toolResultByteBudget(
                request.getToolConfiguration?.().tools ?? request.tools,
              );
              if (nextBudget > resultByteBudget) {
                resultBytesRemaining += nextBudget - resultByteBudget;
                resultByteBudget = nextBudget;
              }
              const content = boundedToolOutput(
                result.modelOutput,
                Math.max(192, resultBytesRemaining - (maximumCalls - callsUsed) * 192),
              );
              resultBytesRemaining -= Buffer.byteLength(content, "utf8");
              results.push({ type: "tool_result", tool_use_id: call.callId, content });
            } catch (error) {
              if (signal.aborted) throw error;
              finish = false;
              yield {
                type: "tool_finished",
                callId: call.callId,
                name: call.name,
                status: "error",
              };
              results.push({
                type: "tool_result",
                tool_use_id: call.callId,
                is_error: true,
                content: JSON.stringify({
                  ok: false,
                  error:
                    error instanceof Error && error.name === "AgentToolValidationError"
                      ? error.message.slice(0, 300)
                      : "Tool unavailable. Do not claim success.",
                }),
              });
            }
          }
          if (finish) {
            yield { type: "usage", usage };
            return;
          }
          if (outputRemaining <= 0)
            throw new ProviderRequestError("The reply ran out of output budget.", true);
          if (results.length) messages.push({ role: "user", content: results });
          if (calls.length) yield { type: "continuation_started", callId: calls.at(-1)!.callId };
        }
        throw new ProviderRequestError("Tool loop ended unexpectedly.", true);
      } catch (error) {
        if (error instanceof ProviderRequestError) throw error;
        if (error instanceof Anthropic.APIError)
          throw new ProviderRequestError(
            `Anthropic request failed (${error.status ?? "network"}).`,
            error.status === undefined || error.status >= 500,
            error.status,
            providerFailureCode(error.status, error.error),
          );
        throw new ProviderRequestError("Anthropic stream failed.", true);
      }
    }
    return { events: events() };
  },
};
