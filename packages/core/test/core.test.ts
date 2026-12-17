import { describe, expect, it } from "vitest";
import {
  defaultSettings,
  fallbackConversationTitle,
  isDefaultConversationTitle,
  normalizeConversationTitle,
  settingsSchema,
} from "../src/index";

describe("settings", () => {
  it("fills every section from an empty file", () => {
    expect(defaultSettings.assistant.name).toBe("Assistant");
    expect(defaultSettings.providers.default).toBe("echo");
    expect(defaultSettings.limits.monthlyBudgetUsd).toBeNull();
  });

  it("drops unknown fields, so a key can never end up in the settings file", () => {
    const parsed = settingsSchema.parse({ providers: { default: "anthropic", apiKey: "secret" } });
    expect(JSON.stringify(parsed)).not.toContain("secret");
  });

  it("keeps settings saved before newer providers existed", () => {
    const old = { default: "compatible", models: { compatible: "mine" } };
    const { providers } = settingsSchema.parse({ providers: old });
    expect(providers).toMatchObject(old);
    expect(providers.models.gemini).toBe("");
  });

  it("rejects bad limits and addresses", () => {
    expect(settingsSchema.safeParse({ limits: { requestsPerMinute: 0 } }).success).toBe(false);
    expect(
      settingsSchema.safeParse({ providers: { compatibleBaseUrl: "file:///etc/passwd" } }).success,
    ).toBe(false);
  });
});

describe("conversation titles", () => {
  it("normalizes a title and recognizes placeholders", () => {
    expect(normalizeConversationTitle(" <chat_title>Fix Linux\ncommands</chat_title> ")).toBe(
      "Fix Linux commands",
    );
    for (const title of ["", "New Chat", "Nouveau chat", "محادثة جديدة"])
      expect(isDefaultConversationTitle(title)).toBe(true);
    expect(isDefaultConversationTitle("Linux automation setup")).toBe(false);
  });

  it("builds a title from the first message without a second model request", () => {
    expect(fallbackConversationTitle("Can you please fix the Linux shell?")).toBe(
      "Fix the Linux shell?",
    );
    expect(fallbackConversationTitle("x".repeat(200)).length).toBeLessThanOrEqual(80);
    expect(fallbackConversationTitle("[Attached file: notes.txt] private data")).toBe(
      "Untitled conversation",
    );
    expect(fallbackConversationTitle("my password: hunter2")).toBe("Account configuration");
  });
});
