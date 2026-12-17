import { describe, expect, it } from "vitest";
import { parseModels } from "../src/api/models.js";

describe("model lists", () => {
  it("reads the efforts and the date Claude reports", () => {
    const yes = { supported: true };
    const no = { supported: false };
    const list = parseModels("anthropic", {
      data: [
        {
          id: "claude-a",
          display_name: "Claude A",
          created_at: "2026-01-01T00:00:00Z",
          capabilities: {
            effort: { supported: true, low: yes, medium: yes, high: yes, xhigh: null, max: yes },
          },
        },
        {
          id: "claude-b",
          capabilities: { effort: { supported: false, low: no, medium: no, high: no, max: no } },
        },
      ],
    });
    expect(list).toEqual([
      {
        id: "claude-a",
        name: "Claude A",
        created: 1767225600,
        efforts: ["low", "medium", "high", "max"],
      },
      { id: "claude-b", efforts: [] },
    ]);
  });

  it("knows which other models can't think", () => {
    const efforts = (provider: "openai" | "openrouter", entry: object) =>
      parseModels(provider, { data: [entry] })[0]?.efforts;
    expect(efforts("openai", { id: "gpt-4o" })).toEqual([]);
    expect(efforts("openai", { id: "gpt-5.2" })).toContain("xhigh");
    expect(efforts("openrouter", { id: "a/b", supported_parameters: ["tools"] })).toEqual([]);
    expect(efforts("openrouter", { id: "a/b", supported_parameters: ["reasoning"] })).toBe(
      undefined,
    );
  });
});
