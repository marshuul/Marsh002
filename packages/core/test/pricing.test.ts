import { describe, expect, it } from "vitest";
import { checkBudget, estimateCost, monthStart } from "../src";

describe("pricing", () => {
  it("estimates cost from per-million prices", () => {
    const cost = estimateCost(
      { inputTokens: 500_000, outputTokens: 100_000 },
      { inputPerMTok: 3, outputPerMTok: 15 },
    );
    expect(cost).toBeCloseTo(3);
    expect(estimateCost({ inputTokens: 1, outputTokens: 1 }, undefined)).toBeNull();
  });

  it("finds the start of the UTC month", () => {
    expect(monthStart(Date.UTC(2026, 11, 16, 12))).toBe(Date.UTC(2026, 11, 1));
  });
});

describe("budget", () => {
  it("allows everything without a limit", () => {
    expect(checkBudget(null, 9_999_999, 4096)).toEqual({ allowed: true, remaining: null });
  });

  it("reserves the maximum reply size against the limit", () => {
    expect(checkBudget(10_000, 5_000, 4096).allowed).toBe(true);
    expect(checkBudget(10_000, 6_000, 4096).allowed).toBe(false);
    expect(checkBudget(10_000, 12_000, 1).remaining).toBe(0);
  });
});
