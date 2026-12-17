import { z } from "zod";

/**
 * Services and apps that speak the OpenAI chat format, so one adapter serves them all.
 * To add one: list it here, then give it a key variable in the server's storage.ts and a label,
 * a description and a logo in the web app's lib/providers.ts.
 */
export const COMPATIBLE_PROVIDERS = {
  ollama: { baseUrl: "http://127.0.0.1:11434/v1", local: true },
  lmstudio: { baseUrl: "http://127.0.0.1:1234/v1", local: true },
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    local: false,
  },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", local: false },
  groq: { baseUrl: "https://api.groq.com/openai/v1", local: false },
  mistral: { baseUrl: "https://api.mistral.ai/v1", local: false },
  deepseek: { baseUrl: "https://api.deepseek.com/v1", local: false },
} as const;
export type PresetProviderId = keyof typeof COMPATIBLE_PROVIDERS;
export const PRESET_PROVIDER_IDS = Object.keys(COMPATIBLE_PROVIDERS) as [
  PresetProviderId,
  ...PresetProviderId[],
];

export const PROVIDER_IDS = [
  "anthropic",
  "openai",
  "xai",
  ...PRESET_PROVIDER_IDS,
  /** Any other server in the OpenAI format, at an address the person enters. */
  "compatible",
  /** The demo that repeats messages. Used until a provider has been chosen. */
  "echo",
] as const;
export const providerIdSchema = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof providerIdSchema>;

/** Used until another Claude model is chosen. The other providers have no default. */
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

/** True for apps on the person's own computer, which need no key and cost nothing. */
export const isLocalProvider = (id: ProviderId): boolean =>
  id in COMPATIBLE_PROVIDERS && COMPATIBLE_PROVIDERS[id as PresetProviderId].local;
