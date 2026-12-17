import { z } from "zod";
import { providerIdSchema } from "./providers";

const FONTS = [
  "reddit",
  "playful",
  "bookish",
  "mono",
  "google",
  "outfit",
  "dynapuff",
  "grandstander",
] as const;
const baseUrl = z.union([z.url({ protocol: /^https?$/ }), z.literal("")]).default("");

/** The colors a person can choose. The interface works out the in-between shades itself. */
export const CUSTOM_COLOR_KEYS = [
  "accent",
  "background",
  "panel",
  "border",
  "text",
  "muted",
  "link",
  "suggestion",
] as const;
const colorSetSchema = z.record(z.enum(CUSTOM_COLOR_KEYS), z.string().regex(/^#[0-9a-f]{6}$/i));
const customColorsSchema = z.object({ light: colorSetSchema, dark: colorSetSchema });
export type CustomColorSet = z.infer<typeof colorSetSchema>;
export type CustomColors = z.infer<typeof customColorsSchema>;

const modelId = z.string().trim().max(200);

/** Prices are USD per million tokens and entered by the user, so they never go stale in code. */
export const modelPriceSchema = z.object({
  inputPerMTok: z.number().min(0).max(1_000),
  outputPerMTok: z.number().min(0).max(1_000),
  cachedInputPerMTok: z.number().min(0).max(1_000).optional(),
});
export type ModelPrice = z.infer<typeof modelPriceSchema>;

/** How long a model may think before it answers. "auto" leaves it to the model. */
export const THINKING_LEVELS = ["auto", "low", "medium", "high", "xhigh", "max"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export const DEFAULT_THINKING_WORDS = ["Cooking...", "Brewing ideas...", "Vibing..."] as const;

export const DEFAULT_INSTRUCTIONS =
  "You are a capable, thoughtful assistant. Be concise by default and give detail when it helps or is asked for. Answer the substance of the message directly, and say so when you are unsure.";

/**
 * User-editable settings (stored as JSON in the data directory).
 * Secrets such as API keys are intentionally NOT part of this schema.
 */
export const settingsSchema = z.object({
  profile: z
    .object({
      /** Only used to greet the user. Never sent to a provider. */
      displayName: z.string().trim().max(60).default(""),
    })
    .prefault({}),
  assistant: z
    .object({
      name: z.string().trim().min(1).max(40).default("Assistant"),
      /** A small square picture as a data URL, or null for the built-in ring. */
      logo: z
        .string()
        .max(420_000)
        .regex(/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
        .nullable()
        .default(null),
      instructions: z.string().max(20_000).default(DEFAULT_INSTRUCTIONS),
      /** Quick-start chips on the empty screen. */
      suggestions: z
        .array(z.string().trim().min(1).max(80))
        .max(8)
        .default([
          "Explain a concept I find difficult",
          "Summarize a document for me",
          "Help me write something",
          "Debug my code",
          "Brainstorm ideas with me",
        ]),
    })
    .prefault({}),
  appearance: z
    .object({
      theme: z.enum(["system", "dark", "light"]).default("system"),
      /** A palette id, or "custom" for the colors below. */
      color: z.string().max(40).default("ipon"),
      customColors: customColorsSchema.nullable().default(null),
      followAccent: z.boolean().default(true),
      sharpCorners: z.boolean().default(false),
      floatingSidebar: z.boolean().default(false),
      /** The start screen's animated characters, the glow behind its message box, and its chips. */
      startBackground: z.boolean().default(true),
      startGlow: z.boolean().default(true),
      startSuggestions: z.boolean().default(true),
      thinkingGlow: z.boolean().default(true),
      /** One of these is shown while the assistant is thinking. */
      thinkingWords: z
        .array(z.string().trim().min(1).max(60))
        .min(1)
        .max(20)
        .default([...DEFAULT_THINKING_WORDS]),
      /** The assistant's logo below the last reply. */
      showOrb: z.boolean().default(true),
      workspaceFont: z.enum(FONTS).default("playful"),
      chatFont: z
        .enum([
          "normal",
          "playful",
          "bookish",
          "mono",
          "google",
          "outfit",
          "dynapuff",
          "grandstander",
        ])
        .default("normal"),
      chatFontSize: z.enum(["small", "normal", "big"]).default("normal"),
      chatLinkColor: z.enum(["default", "2", "3", "4"]).default("default"),
      chatSuggestionColor: z.enum(["default", "2", "3", "4"]).default("default"),
      chatArabicFont: z.enum(["tajawal", "amiri"]).default("tajawal"),
    })
    .prefault({}),
  providers: z
    .object({
      default: providerIdSchema.default("echo"),
      /** Empty means "use the built-in default model", where the provider has one. */
      models: z
        .object({
          anthropic: modelId.default(""),
          openai: modelId.default(""),
          xai: modelId.default(""),
          ollama: modelId.default(""),
          lmstudio: modelId.default(""),
          gemini: modelId.default(""),
          openrouter: modelId.default(""),
          groq: modelId.default(""),
          mistral: modelId.default(""),
          deepseek: modelId.default(""),
          compatible: modelId.default(""),
        })
        .prefault({}),
      /** For "compatible": any server with an OpenAI-style /chat/completions endpoint. */
      compatibleBaseUrl: baseUrl,
      /** Empty means the app's usual address on this computer. */
      ollamaBaseUrl: baseUrl,
      lmstudioBaseUrl: baseUrl,
    })
    .prefault({}),
  thinking: z.enum(THINKING_LEVELS).default("auto"),
  limits: z
    .object({
      requestsPerMinute: z.number().int().min(1).max(1_000).default(60),
      requestsPerHour: z.number().int().min(1).max(10_000).default(1_000),
      /** Spending limit in USD per month. null means no limit. */
      monthlyBudgetUsd: z.number().min(0.01).max(8_000).nullable().default(null),
    })
    .prefault({}),
  /** Prices by model id. A spending limit only works for models with a known price. */
  pricing: z.record(z.string().min(1).max(200), modelPriceSchema).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = settingsSchema.parse({});
