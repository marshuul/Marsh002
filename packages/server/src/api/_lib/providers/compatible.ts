import { runtime } from "../../../runtime.js";
import { ConversationTitleStream } from "../agent/conversationTitle.js";
import {
  type CompatibleProviderId,
  compatibleBaseUrl,
  providerModel,
} from "../agent/modelConfig.js";
import { calculateTokenCost, estimateMaximumCost } from "../agent/pricing.js";
import { abortable } from "../agent/timing.js";
import type { AgentToolCall, NormalizedStreamEvent, ProviderAdapter } from "../agent/types.js";
import { TERMINAL_ARTIFACT_TOOLS } from "../tools/registry.js";
import type { ChatMessage } from "../types.js";
import {
  numberValue,
  ProviderRequestError,
  parseSse,
  providerFailureCode,
  recordValue,
} from "./provider.js";
import {
  boundedToolOutput,
  emptyUsage,
  finishesResponse,
  toolResultByteBudget,
  toolText,
} from "./responses.js";

type WireMessage = Record<string, unknown>;

function toWire(message: ChatMessage): WireMessage {
  if (!message.images?.length) return { role: message.role, content: message.content };
  return {
    role: message.role,
    content: [
      ...(message.content ? [{ type: "text", text: message.content }] : []),
      ...message.images.map((image) => ({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${image.data}` },
      })),
    ],
  };
}

/**
 * Any server with an OpenAI-style /chat/completions endpoint: Ollama, LM Studio, vLLM, OpenRouter.
 * It follows the same event order as the other adapters. Web search is not part of this protocol.
 */
export const createCompatibleProvider = (provider: CompatibleProviderId): ProviderAdapter => ({
  provider,
  estimateMaximumCost,
  calculateActualCost: calculateTokenCost,
  async sendRequest(request, signal) {
    let url: string;
    let model: string;
    try {
      url = `${compatibleBaseUrl(provider)}/chat/completions`;
      model = providerModel(provider);
    } catch (error) {
      throw new ProviderRequestError(
        error instanceof Error ? error.message : "Provider configuration failed.",
        false,
      );
    }
    const apiKey = runtime().secrets.getApiKey(provider);
    const history = request.messages.map(toWire);
    const maximumRounds = Math.max(1, Math.min(request.maximumToolRounds ?? 4, 8));
    const maximumCalls = Math.max(0, Math.min(request.maximumToolCalls ?? 6, 12));
    // Small local models often cannot use tools. If the server says so, answer without them.
    let toolsSupported = true;
    let imagesSupported = true;
    let { thinking } = request;

    const dispatch = async (allowTools: boolean): Promise<Response> => {
      const configuration = request.getToolConfiguration?.();
      const tools =
        allowTools && toolsSupported ? (configuration?.tools ?? request.tools ?? []) : [];
      signal.throwIfAborted();
      await request.onProviderDispatch?.();
      let response: Response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "system",
                content: [request.systemInstruction, configuration?.additionalInstruction]
                  .filter(Boolean)
                  .join("\n"),
              },
              ...history,
            ],
            max_tokens: request.maximumOutputTokens,
            ...(thinking ? { reasoning_effort: thinking } : {}),
            stream: true,
            // Mistral always reports usage and refuses fields it doesn't know.
            ...(provider === "mistral" ? {} : { stream_options: { include_usage: true } }),
            ...(tools.length
              ? {
                  tools: tools.map(({ name, description, parameters }) => ({
                    type: "function",
                    function: { name, description, parameters },
                  })),
                }
              : {}),
          }),
          signal,
        });
      } catch (error) {
        if (signal.aborted) throw error;
        throw new ProviderRequestError(
          `Could not reach ${url}.`,
          false,
          undefined,
          "provider_unreachable",
        );
      }
      if (response.ok) return response;
      const detail = await response.text().catch(() => "");
      if (thinking && response.status < 500 && /reason|think|effort/i.test(detail)) {
        // Not every model can think. It should still answer.
        thinking = undefined;
        return dispatch(allowTools);
      }
      if (imagesSupported && response.status < 500 && /image|vision|multimodal/i.test(detail)) {
        // A chat can contain pictures from another model. A text-only model still gets the words.
        imagesSupported = false;
        let removed = false;
        for (const message of history) {
          if (!Array.isArray(message.content)) continue;
          const parts = message.content as { type: string; text?: string }[];
          const text = parts.find((part) => part.type === "text")?.text ?? "";
          message.content = `${text}\n[A picture was attached here, but this model cannot see pictures.]`;
          removed = true;
        }
        if (removed) return dispatch(allowTools);
      }
      if (tools.length && response.status === 400 && /tool/i.test(detail)) {
        toolsSupported = false;
        return dispatch(false);
      }
      throw new ProviderRequestError(
        `The ${provider} request failed (${response.status}): ${detail.slice(0, 300)}`,
        response.status >= 500,
        response.status,
        providerFailureCode(response.status, detail),
      );
    };
    let response = await dispatch(true);

    async function* events(): AsyncGenerator<NormalizedStreamEvent> {
      const usage = emptyUsage();
      const titleStream = request.includeConversationTitle
        ? new ConversationTitleStream()
        : undefined;
      let titleReported = false;
      let callsUsed = 0;
      let resultByteBudget = toolResultByteBudget(request.tools);
      let resultBytesRemaining = resultByteBudget;
      for (let round = 0; round < maximumRounds; round += 1) {
        if (!response.body) throw new ProviderRequestError("Provider stream is missing.", true);
        let text = "";
        let counts: Record<string, unknown> | undefined;
        let finishReason: unknown;
        const calls = new Map<number, AgentToolCall>();
        for await (const event of parseSse(response.body)) {
          if (event.error)
            throw new ProviderRequestError(
              `The ${provider} server reported an error while streaming.`,
              true,
            );
          // Some services repeat a running total with every piece, so only the last one counts.
          counts = recordValue(event.usage) ?? counts;
          const choice = Array.isArray(event.choices) ? recordValue(event.choices[0]) : undefined;
          const delta = recordValue(choice?.delta);
          finishReason = choice?.finish_reason ?? finishReason;
          if (typeof delta?.content === "string" && delta.content) {
            text += delta.content;
            for (const item of titleStream?.push(delta.content) ?? [
              { type: "text_delta" as const, text: delta.content },
            ]) {
              if (item.type === "title") titleReported = true;
              yield item;
            }
          } else yield { type: "heartbeat" };
          for (const raw of Array.isArray(delta?.tool_calls) ? delta.tool_calls : []) {
            const part = recordValue(raw);
            const details = recordValue(part?.function);
            // Gemini sends whole calls without an index. A new id then means a new call.
            const index =
              typeof part?.index === "number"
                ? part.index
                : typeof part?.id === "string" && part.id
                  ? ([...calls].find(([, known]) => known.callId === part.id)?.[0] ?? calls.size)
                  : Math.max(0, calls.size - 1);
            let call = calls.get(index);
            if (!call) {
              call = {
                callId:
                  typeof part?.id === "string" && part.id ? part.id : `call-${round}-${index}`,
                name: "",
                argumentsJson: "",
              };
              calls.set(index, call);
            }
            // Gemini signs its calls and expects the signature back with the history.
            if (part?.extra_content !== undefined) call.extraContent = part.extra_content;
            if (typeof details?.name === "string" && details.name && !call.name) {
              call.name = details.name;
              yield { type: "tool_started", callId: call.callId, name: call.name };
            }
            if (typeof details?.arguments === "string") call.argumentsJson += details.arguments;
            if (Buffer.byteLength(call.argumentsJson, "utf8") > 64 * 1024)
              throw new ProviderRequestError("Tool arguments exceeded their limit.", true);
          }
        }
        if (counts) {
          const prompt = numberValue(counts.prompt_tokens);
          const completion = numberValue(counts.completion_tokens);
          // Gemini leaves thinking out of the completion and only adds it to the total.
          const hidden = Math.max(0, numberValue(counts.total_tokens) - prompt - completion);
          usage.inputTokens += prompt;
          usage.outputTokens += completion + hidden;
          usage.reasoningTokens +=
            numberValue(recordValue(counts.completion_tokens_details)?.reasoning_tokens) || hidden;
          usage.cachedInputTokens += numberValue(
            recordValue(counts.prompt_tokens_details)?.cached_tokens,
          );
        } else {
          // Not every local server reports usage. About four characters per token is close enough to track.
          usage.inputTokens += Math.ceil(Buffer.byteLength(JSON.stringify(history), "utf8") / 4);
          usage.outputTokens += Math.ceil(text.length / 4);
        }
        await request.onUsageCheckpoint?.({ ...usage });
        if (titleStream) yield* titleStream.flush();
        if (finishReason === "length")
          throw new ProviderRequestError("The reply reached the output limit.", true);
        const requested = [...calls.values()].filter((call) => call.name);
        if (!requested.length) {
          yield { type: "usage", usage };
          return;
        }
        if (callsUsed + requested.length > maximumCalls || round + 1 >= maximumRounds)
          throw new ProviderRequestError("Provider exceeded its tool limit.", true);
        history.push({
          role: "assistant",
          content: text || null,
          tool_calls: requested.map((call) => ({
            id: call.callId,
            type: "function",
            function: { name: call.name, arguments: call.argumentsJson || "{}" },
            ...(call.extraContent === undefined ? {} : { extra_content: call.extraContent }),
          })),
        });
        let finish = requested.every(finishesResponse);
        for (const call of requested) {
          callsUsed += 1;
          call.argumentsJson ||= "{}";
          if (request.includeConversationTitle && !titleReported) {
            const title = toolText(call.argumentsJson, "conversationTitle");
            if (title && title.length <= 80) {
              titleReported = true;
              yield { type: "title", title };
            }
          }
          const preamble = toolText(call.argumentsJson);
          if (preamble) yield { type: "tool_preamble", callId: call.callId, text: preamble };
          let output: Record<string, unknown>;
          try {
            if (!request.executeTool) throw new Error("Tool executor unavailable.");
            const result = await abortable(request.executeTool(call), signal);
            output = result.modelOutput;
            if (output.ok === false || !result.artifacts?.length) finish = false;
            for (const artifact of result.artifacts ?? [])
              yield { type: "artifact", artifact, callId: call.callId };
            yield {
              type: "tool_finished",
              callId: call.callId,
              name: call.name,
              status: output.ok === false ? "error" : "complete",
              ...(result.receipt ? { receipt: result.receipt } : {}),
            };
            const after =
              TERMINAL_ARTIFACT_TOOLS.has(call.name) &&
              output.ok !== false &&
              result.artifacts?.length
                ? toolText(call.argumentsJson, "afterMessage")
                : undefined;
            if (after) yield { type: "text_delta", text: `${after}\n\n` };
          } catch (error) {
            if (signal.aborted) throw error;
            finish = false;
            output = {
              ok: false,
              error:
                error instanceof Error && error.name === "AgentToolValidationError"
                  ? error.message.slice(0, 300)
                  : "Tool unavailable. Do not claim success.",
            };
            yield { type: "tool_finished", callId: call.callId, name: call.name, status: "error" };
          }
          const nextBudget = toolResultByteBudget(
            request.getToolConfiguration?.().tools ?? request.tools,
          );
          if (nextBudget > resultByteBudget) {
            resultBytesRemaining += nextBudget - resultByteBudget;
            resultByteBudget = nextBudget;
          }
          const content = boundedToolOutput(
            output,
            Math.max(192, resultBytesRemaining - (maximumCalls - callsUsed) * 192),
          );
          resultBytesRemaining -= Buffer.byteLength(content, "utf8");
          history.push({ role: "tool", tool_call_id: call.callId, content });
        }
        if (finish) {
          yield { type: "usage", usage };
          return;
        }
        yield { type: "continuation_started", callId: requested.at(-1)?.callId ?? "" };
        response = await dispatch(round + 2 < maximumRounds && callsUsed < maximumCalls);
      }
      throw new ProviderRequestError("Tool loop ended unexpectedly.", true);
    }
    return { events: events() };
  },
});
