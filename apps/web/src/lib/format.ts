import type { UsageSummary } from "@marsh002/core";

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function formatUsd(n: number): string {
  return n < 0.01 && n > 0 ? "<$0.01" : `$${n.toFixed(2)}`;
}

/** One-line monthly usage summary for the sidebar. */
export function formatUsageLine(usage: UsageSummary): string {
  const used = usage.month.inputTokens + usage.month.outputTokens;
  const parts = [
    usage.limit !== null
      ? `${formatTokens(used)} / ${formatTokens(usage.limit)} tokens`
      : `${formatTokens(used)} tokens this month`,
  ];
  if (usage.month.costUsd !== null) {
    const cost = formatUsd(usage.month.costUsd);
    parts.push(cost.startsWith("<") ? cost : `~${cost}`);
  }
  return parts.join(" · ");
}
