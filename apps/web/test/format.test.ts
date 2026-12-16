import { describe, expect, it } from "vitest";
import { formatTokens, formatUsageLine, formatUsd } from "../src/lib/format";

describe("format", () => {
  it("abbreviates token counts", () => {
    expect(formatTokens(999)).toBe("999");
    expect(formatTokens(1500)).toBe("1.5k");
    expect(formatTokens(2_500_000)).toBe("2.5M");
  });

  it("formats small dollar amounts", () => {
    expect(formatUsd(0.004)).toBe("<$0.01");
    expect(formatUsd(1.234)).toBe("$1.23");
  });

  it("describes usage with a limit and cost", () => {
    const line = formatUsageLine({
      allTime: { inputTokens: 0, outputTokens: 0, messages: 0 },
      month: { inputTokens: 1000, outputTokens: 500, costUsd: 0.5 },
      limit: 10_000,
      remaining: 8500,
    });
    expect(line).toBe("1.5k / 10.0k tokens · ~$0.50");
  });
});
