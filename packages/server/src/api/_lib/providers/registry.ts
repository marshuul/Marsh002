import type { ProviderAdapter, ProviderId } from "../agent/types.js";
import { anthropicProvider } from "./anthropic.js";
import { compatibleProvider } from "./compatible.js";
import { echoProvider } from "./echo.js";
import { openAiProvider } from "./openai.js";
import { xaiProvider } from "./xai.js";

const PROVIDERS: Readonly<Record<ProviderId, ProviderAdapter>> = {
  anthropic: anthropicProvider,
  openai: openAiProvider,
  xai: xaiProvider,
  compatible: compatibleProvider,
  echo: echoProvider,
};

export function providerAdapter(provider: ProviderId): ProviderAdapter {
  return PROVIDERS[provider];
}
