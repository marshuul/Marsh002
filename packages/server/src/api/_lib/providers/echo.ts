import { calculateTokenCost, estimateMaximumCost } from "../agent/pricing.js";
import type { NormalizedStreamEvent, ProviderAdapter } from "../agent/types.js";
import { emptyUsage } from "./responses.js";

/** A stand-in that needs no API key, so the app can be tried (and tested) without a provider account. */
export const echoProvider: ProviderAdapter = {
  provider: "echo",
  estimateMaximumCost,
  calculateActualCost: calculateTokenCost,
  async sendRequest(request, signal) {
    await request.onProviderDispatch?.();
    const prompt = request.messages.at(-1)?.content.trim() ?? "";
    const reply = `This is **demo mode**: no AI is connected yet, so I can only repeat what you send.\n\n${
      prompt
        ? prompt
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n")
        : "> (no text)"
    }\n\nOpen **Settings → Providers** to connect a real model.`;
    async function* events(): AsyncGenerator<NormalizedStreamEvent> {
      for (const piece of reply.match(/\S+\s*|\s+/g) ?? []) {
        signal.throwIfAborted();
        yield { type: "text_delta", text: piece };
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
      const usage = {
        ...emptyUsage(),
        inputTokens: Math.ceil(prompt.length / 4),
        outputTokens: Math.ceil(reply.length / 4),
      };
      await request.onUsageCheckpoint?.(usage);
      yield { type: "usage", usage };
    }
    return { events: events() };
  },
};
