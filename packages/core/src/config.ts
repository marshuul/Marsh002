import { z } from "zod";

export const providerKindSchema = z.enum(["echo", "openai-compatible", "anthropic"]);
export type ProviderKind = z.infer<typeof providerKindSchema>;

/**
 * User-editable settings (stored as JSON in the data directory).
 * Secrets such as API keys are intentionally NOT part of this schema.
 */
export const settingsSchema = z.object({
  assistant: z
    .object({
      name: z.string().trim().min(1).max(40).default("Assistant"),
      systemPrompt: z.string().max(20_000).default("You are a helpful, concise assistant."),
      /** Quick-start chips on the empty screen. */
      suggestions: z
        .array(z.string().trim().min(1).max(80))
        .max(8)
        .default([
          "Explain a concept",
          "Summarize some text",
          "Help me write something",
          "Debug my code",
          "Brainstorm ideas",
        ]),
    })
    .prefault({}),
  provider: z
    .object({
      kind: providerKindSchema.default("echo"),
      baseUrl: z.url().optional(),
      model: z.string().trim().min(1).max(200).default("echo-1"),
      maxOutputTokens: z.number().int().min(1).max(200_000).default(4096),
    })
    .prefault({}),
  theme: z
    .object({
      mode: z.enum(["system", "light", "dark"]).default("system"),
      accent: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    })
    .prefault({}),
  limits: z
    .object({
      requestsPerMinute: z.number().int().min(1).max(10_000).default(30),
      /** Token budget per calendar month (UTC). null means unlimited. */
      monthlyTokenLimit: z.number().int().min(1).nullable().default(null),
    })
    .prefault({}),
  /** User-entered prices per model, in USD per million tokens. Used to estimate cost. */
  pricing: z
    .record(
      z.string().min(1).max(200),
      z.object({
        inputPerMTok: z.number().min(0).max(100_000),
        outputPerMTok: z.number().min(0).max(100_000),
      }),
    )
    .default({}),
});

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = settingsSchema.parse({});
