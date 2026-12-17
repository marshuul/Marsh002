import type { ProviderAdapter, ProviderId } from "../agent/types.js";
import { anthropicProvider } from "./anthropic.js";
import { createCompatibleProvider } from "./compatible.js";
import { echoProvider } from "./echo.js";
import { openAiProvider } from "./openai.js";
import { xaiProvider } from "./xai.js";

const PROVIDERS: Readonly<Record<ProviderId, ProviderAdapter>> = {
  anthropic: anthropicProvider,
  openai: openAiProvider,
  xai: xaiProvider,
  ollama: createCompatibleProvider("ollama"),
  lmstudio: createCompatibleProvider("lmstudio"),
  gemini: createCompatibleProvider("gemini"),
  openrouter: createCompatibleProvider("openrouter"),
  groq: createCompatibleProvider("groq"),
  mistral: createCompatibleProvider("mistral"),
  deepseek: createCompatibleProvider("deepseek"),
  compatible: createCompatibleProvider("compatible"),
  echo: echoProvider,
};

export function providerAdapter(provider: ProviderId): ProviderAdapter {
  return PROVIDERS[provider];
}
