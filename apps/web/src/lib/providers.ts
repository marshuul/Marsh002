import type { ProviderId } from "../types/agent";

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  xai: "xAI",
  compatible: "OpenAI-compatible",
  echo: "Demo (no AI)",
};

/** Providers with a built-in live web search tool. */
export const WEB_SEARCH_PROVIDERS: ReadonlySet<ProviderId> = new Set([
  "anthropic",
  "openai",
  "xai",
]);
