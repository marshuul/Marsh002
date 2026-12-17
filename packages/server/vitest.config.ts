import { defineConfig } from "vitest/config";

// Keys in the developer's shell must not leak into tests: a test should never reach a real provider.
export default defineConfig({
  test: {
    env: {
      ANTHROPIC_API_KEY: "",
      OPENAI_API_KEY: "",
      XAI_API_KEY: "",
      GEMINI_API_KEY: "",
      OPENROUTER_API_KEY: "",
      GROQ_API_KEY: "",
      MISTRAL_API_KEY: "",
      DEEPSEEK_API_KEY: "",
      OLLAMA_API_KEY: "",
      LMSTUDIO_API_KEY: "",
      MARSH002_COMPATIBLE_API_KEY: "",
    },
  },
});
