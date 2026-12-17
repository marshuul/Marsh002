import type { ProviderId } from "../types/agent";

export type ConfigurableProvider = Exclude<ProviderId, "echo">;

export interface ProviderInfo {
  label: string;
  description: string;
  /** Example for the model field. */
  modelPlaceholder: string;
  /** Anthropic is the only one with a built-in default model. */
  modelOptional?: boolean;
  /** Apps on this computer have no key. A custom server may or may not want one. */
  key: "required" | "optional" | "none";
}

/** Every provider a person can pick, in menu order. */
export const PROVIDERS: Record<ConfigurableProvider, ProviderInfo> = {
  ollama: {
    label: "Ollama",
    description: "Free models on your own computer.",
    modelPlaceholder: "Model name, as shown by ollama list",
    key: "none",
  },
  lmstudio: {
    label: "LM Studio",
    description: "Free models on your own computer. Start its local server first.",
    modelPlaceholder: "Model id",
    key: "none",
  },
  openai: {
    label: "OpenAI",
    description: "GPT models. Get a key at platform.openai.com.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  anthropic: {
    label: "Anthropic",
    description: "Claude models. Get a key at console.anthropic.com.",
    modelPlaceholder: "claude-opus-5-5",
    modelOptional: true,
    key: "required",
  },
  gemini: {
    label: "Gemini",
    description: "Google's models. Get a key at aistudio.google.com.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  xai: {
    label: "xAI",
    description: "Grok models. Get a key at console.x.ai.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  openrouter: {
    label: "OpenRouter",
    description: "Hundreds of models with one key. Get it at openrouter.ai.",
    modelPlaceholder: "company/model",
    key: "required",
  },
  groq: {
    label: "Groq",
    description: "Open models, served fast. Get a key at console.groq.com.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  mistral: {
    label: "Mistral",
    description: "Mistral models. Get a key at console.mistral.ai.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  deepseek: {
    label: "DeepSeek",
    description: "DeepSeek models. Get a key at platform.deepseek.com.",
    modelPlaceholder: "Model id",
    key: "required",
  },
  compatible: {
    label: "Custom",
    description: "Any server that speaks the OpenAI chat format.",
    modelPlaceholder: "Model id",
    key: "optional",
  },
};

export const PROVIDER_CHOICES = Object.keys(PROVIDERS) as ConfigurableProvider[];

export const providerLabel = (id: ProviderId): string =>
  id === "echo" ? "Demo" : PROVIDERS[id].label;

/** Providers with a built-in live web search tool. */
export const WEB_SEARCH_PROVIDERS: ReadonlySet<ProviderId> = new Set([
  "anthropic",
  "openai",
  "xai",
]);
