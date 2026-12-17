import {
  COMPATIBLE_PROVIDERS,
  DEFAULT_CLAUDE_MODEL,
  isLocalProvider,
  type PresetProviderId,
} from "@marsh002/core";
import { runtime } from "../../../runtime.js";
import type { ProviderId } from "./types.js";

/** Only Claude has a built-in default. The other providers need a model id from Settings. */
const DEFAULT_MODELS: Partial<Record<ProviderId, string>> = {
  anthropic: DEFAULT_CLAUDE_MODEL,
  echo: "demo",
};

export type CompatibleProviderId = PresetProviderId | "compatible";

export class ProviderNotConfiguredError extends Error {}

export function defaultProvider(): ProviderId {
  return runtime().settings.get().providers.default;
}

export function configuredModel(provider: ProviderId): string {
  const model = provider === "echo" ? "" : runtime().settings.get().providers.models[provider];
  return model || DEFAULT_MODELS[provider] || "";
}

export function providerModel(provider: ProviderId): string {
  const model = configuredModel(provider);
  if (!model) throw new ProviderNotConfiguredError(`No model is set for ${provider}.`);
  return model;
}

export function providerApiKey(provider: ProviderId): string {
  const key = runtime().secrets.getApiKey(provider);
  if (!key) throw new ProviderNotConfiguredError(`No API key is set for ${provider}.`);
  return key;
}

/** Address of a server in the OpenAI format, without a trailing slash. */
export function compatibleBaseUrl(provider: CompatibleProviderId): string {
  const { compatibleBaseUrl, ollamaBaseUrl, lmstudioBaseUrl } = runtime().settings.get().providers;
  const custom = {
    compatible: compatibleBaseUrl,
    ollama: ollamaBaseUrl,
    lmstudio: lmstudioBaseUrl,
  }[provider as string];
  const url = custom || (provider === "compatible" ? "" : COMPATIBLE_PROVIDERS[provider].baseUrl);
  if (!url) throw new ProviderNotConfiguredError("No base URL is set for the custom provider.");
  return url.replace(/\/+$/, "");
}

/** True once the provider has everything a request needs. */
export function isProviderConfigured(provider: ProviderId): boolean {
  if (provider === "echo") return true;
  if (!configuredModel(provider)) return false;
  if (provider === "compatible") return runtime().settings.get().providers.compatibleBaseUrl !== "";
  return isLocalProvider(provider) || runtime().secrets.getApiKey(provider) !== undefined;
}
