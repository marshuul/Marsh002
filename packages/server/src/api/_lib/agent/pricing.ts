import type { ModelPrice } from "@marsh002/core";
import { isLocalProvider } from "@marsh002/core";
import { runtime } from "../../../runtime.js";
import { type CompatibleProviderId, compatibleBaseUrl } from "./modelConfig.js";
import type {
  CostEstimateInput,
  CostUnits,
  NormalizedUsage,
  PricingVersion,
  ProviderId,
} from "./types.js";

export const COST_UNITS_PER_USD = 1_000_000_000_000;
export const XAI_TICK_TO_COST_UNITS = 100;

/** Prices for the built-in default models, in USD per million tokens. Settings override them. */
const KNOWN_PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-opus-5-5": { inputPerMTok: 4, outputPerMTok: 20, cachedInputPerMTok: 0.2 },
  "claude-sonnet-5-5": { inputPerMTok: 2, outputPerMTok: 10, cachedInputPerMTok: 0.1 },
  "claude-fable-5-2": { inputPerMTok: 8, outputPerMTok: 40, cachedInputPerMTok: 0.2 },
};

/** Fees per web search call and the safety margin per image, which token prices do not cover. */
const NO_EXTRAS = { webSearchUnitsPerCall: 0, imageSafetyUnitsPerImage: 0 };
const EXTRAS: Readonly<Partial<Record<ProviderId, typeof NO_EXTRAS>>> = {
  anthropic: { webSearchUnitsPerCall: 10_000_000_000, imageSafetyUnitsPerImage: 500_000_000 },
  openai: { webSearchUnitsPerCall: 10_000_000_000, imageSafetyUnitsPerImage: 500_000_000 },
  xai: { webSearchUnitsPerCall: 5_000_000_000, imageSafetyUnitsPerImage: 10_000_000_000 },
};

function runsLocally(provider: ProviderId): boolean {
  if (provider === "echo") return true;
  if (provider !== "compatible" && !isLocalProvider(provider)) return false;
  try {
    return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(
      new URL(compatibleBaseUrl(provider as CompatibleProviderId)).hostname,
    );
  } catch {
    return false;
  }
}

export function priceFor(model: string): ModelPrice | undefined {
  return runtime().settings.get().pricing[model] ?? KNOWN_PRICES[model];
}

function checkedInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function prorate(count: number, unitsPerMillion: number): number {
  checkedInteger(count, "Token count");
  checkedInteger(unitsPerMillion, "Pricing rate");
  const value = (BigInt(count) * BigInt(unitsPerMillion) + 999_999n) / 1_000_000n;
  const result = Number(value);
  return checkedInteger(result, "Calculated cost");
}

export function pricingFor(provider: ProviderId, model: string): PricingVersion {
  const price = priceFor(model);
  const units = (usd: number) => Math.round(usd * COST_UNITS_PER_USD);
  const input = price?.inputPerMTok ?? 0;
  return {
    id: `${provider}:${model}:${price ? `${price.inputPerMTok}/${price.cachedInputPerMTok ?? "-"}/${price.outputPerMTok}` : "unpriced"}`,
    provider,
    model,
    known: price !== undefined || runsLocally(provider),
    inputUnitsPerMillionTokens: units(input),
    cachedInputUnitsPerMillionTokens: units(price?.cachedInputPerMTok ?? input),
    // Anthropic charges 25% extra to write its prompt cache. The others do not bill cache writes.
    cacheWriteUnitsPerMillionTokens: units(provider === "anthropic" ? input * 1.25 : input),
    outputUnitsPerMillionTokens: units(price?.outputPerMTok ?? 0),
    ...(EXTRAS[provider] ?? NO_EXTRAS),
  };
}

export function estimateMaximumCost(input: CostEstimateInput, pricing: PricingVersion): CostUnits {
  const inputCost = prorate(
    input.conservativeInputTokens,
    Math.max(pricing.inputUnitsPerMillionTokens, pricing.cacheWriteUnitsPerMillionTokens),
  );
  const outputCost = prorate(input.maximumOutputTokens, pricing.outputUnitsPerMillionTokens);
  const tools = checkedInteger(
    input.maximumWebSearchCalls * pricing.webSearchUnitsPerCall,
    "Maximum tool cost",
  );
  const images = checkedInteger(
    input.imageCount * pricing.imageSafetyUnitsPerImage,
    "Maximum image cost",
  );
  return checkedInteger(inputCost + outputCost + tools + images, "Reservation");
}

export function calculateTokenCost(usage: NormalizedUsage, pricing: PricingVersion): CostUnits {
  if (usage.providerReportedCostUnits !== undefined) {
    return checkedInteger(usage.providerReportedCostUnits, "Provider cost");
  }
  const uncachedInput = Math.max(
    0,
    usage.inputTokens - usage.cachedInputTokens - usage.cacheWriteTokens,
  );
  return checkedInteger(
    prorate(uncachedInput, pricing.inputUnitsPerMillionTokens) +
      prorate(usage.cachedInputTokens, pricing.cachedInputUnitsPerMillionTokens) +
      prorate(usage.cacheWriteTokens, pricing.cacheWriteUnitsPerMillionTokens) +
      prorate(usage.outputTokens, pricing.outputUnitsPerMillionTokens) +
      checkedInteger(usage.toolCalls * pricing.webSearchUnitsPerCall, "Actual tool cost"),
    "Actual cost",
  );
}

/** Faster than current models generate, so hidden reasoning is not undercounted. */
const ESTIMATED_TOKENS_PER_SECOND = 100;

/**
 * Cost of a provider call that was cut off (Stop, a timeout, a dropped connection) before it
 * reported its usage: the input that was sent, plus the larger of the text received so far and
 * what a fast model could have generated in that time.
 */
export function estimateInterruptedCost(
  input: {
    inputTokens: number;
    receivedCharacters: number;
    elapsedMs: number;
    maximumOutputTokens: number;
  },
  pricing: PricingVersion,
): CostUnits {
  const received = Math.ceil(input.receivedCharacters / 3);
  const generated = Math.ceil((Math.max(0, input.elapsedMs) / 1000) * ESTIMATED_TOKENS_PER_SECOND);
  return checkedInteger(
    prorate(
      input.inputTokens,
      Math.max(pricing.inputUnitsPerMillionTokens, pricing.cacheWriteUnitsPerMillionTokens),
    ) +
      prorate(
        Math.min(input.maximumOutputTokens, Math.max(received, generated)),
        pricing.outputUnitsPerMillionTokens,
      ),
    "Interrupted cost",
  );
}

export function xaiTicksToCostUnits(ticks: number): CostUnits {
  return checkedInteger(checkedInteger(ticks, "xAI ticks") * XAI_TICK_TO_COST_UNITS, "xAI cost");
}
