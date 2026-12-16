import type { ProviderAdapter, ProviderKind } from "@marsh002/core";
import { AnthropicProvider } from "./anthropic";
import { EchoProvider } from "./echo";
import { OpenAICompatibleProvider } from "./openaiCompatible";

export { AnthropicProvider } from "./anthropic";
export { EchoProvider } from "./echo";
export { OpenAICompatibleProvider } from "./openaiCompatible";
export { parseSse } from "./sse";

export interface CreateProviderOptions {
  kind: ProviderKind;
  apiKey?: string | undefined;
  baseUrl?: string | undefined;
}

/** Builds the adapter for the configured provider kind. */
export function createProvider(options: CreateProviderOptions): ProviderAdapter {
  switch (options.kind) {
    case "echo":
      return new EchoProvider();
    case "openai-compatible":
      return new OpenAICompatibleProvider({
        apiKey: requireKey(options),
        ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
      });
    case "anthropic":
      return new AnthropicProvider({
        apiKey: requireKey(options),
        ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
      });
  }
}

function requireKey(options: CreateProviderOptions): string {
  if (!options.apiKey) throw new Error(`An API key is required for provider "${options.kind}".`);
  return options.apiKey;
}
