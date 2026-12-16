import { PROVIDER_IDS } from "@marsh002/core";
import { runtime } from "../../../runtime.js";
import { defaultProvider, providerModel } from "./modelConfig.js";
import { COST_UNITS_PER_USD } from "./pricing.js";
import type { AccountPolicy, ProviderId, RequestLimits } from "./types.js";

const REQUEST_LIMITS: RequestLimits = {
  maximumMessages: 60,
  maximumMessageCharacters: 20_000,
  maximumMessageBytes: 48 * 1024,
  maximumCombinedCharacters: 80_000,
  maximumCombinedBytes: 192 * 1024,
  maximumConservativeInputTokens: 130_000,
  maximumOutputTokens: 16_384,
  maximumImagesPerRequest: 3,
  maximumFilesPerRequest: 6,
};

const WEB_SEARCH_PROVIDERS: ReadonlySet<ProviderId> = new Set(["anthropic", "openai", "xai"]);

export class InvalidProviderOverrideError extends Error {}

function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && (PROVIDER_IDS as readonly string[]).includes(value);
}

/** Everything one request is allowed to do, taken from the saved settings. */
export function resolveAccountPolicy(providerOverride?: unknown): AccountPolicy {
  if (providerOverride !== undefined && !isProviderId(providerOverride))
    throw new InvalidProviderOverrideError();
  const provider = providerOverride ?? defaultProvider();
  const { limits } = runtime().settings.get();
  return {
    provider,
    providerModel: providerModel(provider),
    allowanceUnits:
      limits.monthlyBudgetUsd === null
        ? null
        : Math.round(limits.monthlyBudgetUsd * COST_UNITS_PER_USD),
    capabilities: {
      persistentMemory: true,
      webSearch: WEB_SEARCH_PROVIDERS.has(provider),
      attachments: true,
    },
    requestLimits: REQUEST_LIMITS,
    rateLimits: {
      requestsPerMinute: limits.requestsPerMinute,
      requestsPerHour: limits.requestsPerHour,
      maximumRunningRequests: 16,
    },
  };
}
