import type { Usage } from "./provider";

/** Prices are USD per million tokens and entered by the user, so they never go stale in code. */
export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
}

export function estimateCost(usage: Usage, price: ModelPrice | undefined): number | null {
  if (!price) return null;
  return (
    (usage.inputTokens / 1_000_000) * price.inputPerMTok +
    (usage.outputTokens / 1_000_000) * price.outputPerMTok
  );
}

/** Start of the calendar month (UTC) containing `now`, in epoch milliseconds. */
export function monthStart(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

export interface BudgetCheck {
  allowed: boolean;
  /** Tokens left in the budget, or null when no limit is set. */
  remaining: number | null;
}

/**
 * Reserves `reserve` tokens (the maximum a reply may use) against the monthly limit.
 * A reply is refused when it could push usage past the limit.
 */
export function checkBudget(
  limit: number | null,
  usedThisMonth: number,
  reserve: number,
): BudgetCheck {
  if (limit === null) return { allowed: true, remaining: null };
  const remaining = Math.max(0, limit - usedThisMonth);
  return { allowed: usedThisMonth + reserve <= limit, remaining };
}
