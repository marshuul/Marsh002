import { describe, expect, it } from "vitest";
import { effortLevels, isSameModel, topModels } from "../src/lib/models";
import type { ConfigurableProvider } from "../src/lib/providers";

const top = (provider: ConfigurableProvider, ids: string[], current = "") =>
  topModels(
    provider,
    ids.map((id) => ({ id })),
    current,
  ).map(({ id }) => id);

describe("the short list of models", () => {
  it("has the newest version of each family, without dated copies", () => {
    expect(
      top("anthropic", [
        "claude-haiku-5-5",
        "claude-opus-4-20250514",
        "claude-opus-5",
        "claude-opus-5-5",
        "claude-sonnet-5-5",
        "claude-fable-5-2",
      ]),
    ).toEqual(["claude-opus-5-5", "claude-haiku-5-5", "claude-sonnet-5-5", "claude-fable-5-2"]);
  });

  it("puts a company's main models before side projects and sizes", () => {
    expect(
      top("gemini", ["gemma-9", "gemini-3-pro", "gemini-4-pro", "gemini-4-flash", "gemma-3"]),
    ).toEqual(["gemini-4-pro", "gemini-4-flash", "gemma-9"]);
    expect(top("openai", ["gpt-4-0613", "gpt-5.2-codex", "gpt-5.2", "gpt-5.2-mini"])).toEqual([
      "gpt-5.2",
      "gpt-5.2-mini",
      "gpt-5.2-codex",
    ]);
  });

  it("always includes the model in use", () => {
    const ids = ["a-1", "b-2", "c-3", "d-4", "e-5"];
    expect(top("ollama", ids, "a-1")).toEqual(["a-1", "e-5", "d-4", "c-3"]);
    expect(isSameModel("gemma:latest", "gemma")).toBe(true);
    expect(isSameModel("gemma:2b", "gemma")).toBe(false);
  });

  it("offers the levels a model has, and Auto always", () => {
    expect(effortLevels()).toEqual(["auto", "low", "medium", "high"]);
    expect(effortLevels({ id: "a", efforts: [] })).toEqual(["auto"]);
    expect(effortLevels({ id: "a", efforts: ["low", "max"] })).toEqual(["auto", "low", "max"]);
  });
});
