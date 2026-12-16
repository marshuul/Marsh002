import { describe, expect, it } from "vitest";
import { defaultSettings, settingsSchema } from "../src";

describe("settings", () => {
  it("fills every default from an empty object", () => {
    expect(defaultSettings.assistant.name).toBe("Assistant");
    expect(defaultSettings.provider.kind).toBe("echo");
    expect(defaultSettings.limits.requestsPerMinute).toBe(30);
  });

  it("rejects an invalid accent color", () => {
    expect(settingsSchema.safeParse({ theme: { accent: "purple" } }).success).toBe(false);
  });

  it("keeps partial overrides", () => {
    const s = settingsSchema.parse({ assistant: { name: "Ada" } });
    expect(s.assistant.name).toBe("Ada");
    expect(s.theme.mode).toBe("system");
  });
});
