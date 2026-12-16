import { runtime } from "../../../runtime.js";
import type { ProviderId } from "./types.js";

/** Only Claude has a built-in default. The other providers need a model id from Settings. */
const DEFAULT_MODELS: Partial<Record<ProviderId, string>> = {
  anthropic: "claude-opus-5-5",
  echo: "demo",
};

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

/** Base URL of the OpenAI-compatible server, without a trailing slash. */
export function compatibleBaseUrl(): string {
  const url = runtime().settings.get().providers.compatibleBaseUrl.replace(/\/+$/, "");
  if (!url) throw new ProviderNotConfiguredError("No base URL is set for the compatible provider.");
  return url;
}

/** True once the provider has everything a request needs. */
export function isProviderConfigured(provider: ProviderId): boolean {
  if (provider === "echo") return true;
  if (!configuredModel(provider)) return false;
  // Local servers usually need no key, so the compatible provider only needs its address.
  return provider === "compatible"
    ? runtime().settings.get().providers.compatibleBaseUrl !== ""
    : runtime().secrets.getApiKey(provider) !== undefined;
}
