import { differenceInCalendarDays } from "date-fns";
import type { ConversationMeta } from "../types/agent";
import type { TFunction } from "./i18n";

export type DateGroupKey = "today" | "yesterday" | "thisWeek" | "thisMonth" | "thisYear" | "older";

/**
 * Buckets a timestamp into a relative date group (mutually exclusive — used
 * for Archives' section headers). Rolling day-count windows, not calendar
 * week/month boundaries — a fixed number of elapsed days per bucket,
 * independent of what day of the week/month "today" happens to be.
 *
 * This used to be calendar-boundary based (`startOfWeek`/`isSameMonth`),
 * which broke down whenever "today" sat near a boundary: `startOfWeek`
 * defaults to Sunday, so on a Sunday, "this week" collapsed to just
 * that one day — everything from the rest of the week (still clearly
 * "this week" to a user) fell through to "This Month" or later. Rolling
 * windows can't do that: "this week" always means "the last 7 days",
 * full stop, for any "today" whatsoever. These widths (7/30/365 days) are
 * also what `matchesDateFilter` below uses, so an item's section header
 * here is never at odds with which filter pill matches it.
 */
export function getDateGroup(timestamp: number, now: number = Date.now()): DateGroupKey {
  const diffDays = differenceInCalendarDays(new Date(now), new Date(timestamp));

  if (diffDays <= 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return "thisWeek";
  if (diffDays < 30) return "thisMonth";
  if (diffDays < 365) return "thisYear";
  return "older";
}

/**
 * Whether a timestamp falls within a cumulative date-filter window (for filter pills,
 * as opposed to `getDateGroup`'s mutually-exclusive buckets used for section headers).
 * "Today"/"Yesterday" are exact calendar days; "This Week"/"This Month"/"This Year"
 * are inclusive of everything more recent too, matching how a user reads the label —
 * a chat from today is still "this week" and "this month". Same rolling
 * (not calendar) boundaries as `getDateGroup` — see its doc comment for why.
 */
export function matchesDateFilter(
  timestamp: number,
  filter: DateGroupKey,
  now: number = Date.now(),
): boolean {
  const diffDays = differenceInCalendarDays(new Date(now), new Date(timestamp));

  switch (filter) {
    case "today":
      return diffDays <= 0;
    case "yesterday":
      return diffDays === 1;
    case "thisWeek":
      return diffDays < 7;
    case "thisMonth":
      return diffDays < 30;
    case "thisYear":
      return diffDays < 365;
    case "older":
      return diffDays >= 365;
  }
}

/** Display order of the groups. */
export const DATE_GROUP_ORDER: DateGroupKey[] = [
  "today",
  "yesterday",
  "thisWeek",
  "thisMonth",
  "thisYear",
  "older",
];

/* -------------------------------------------------------------------------
 * Sidebar / My Chats grouping — rolling-window buckets (below).
 *
 * Distinct from `getDateGroup`/`matchesDateFilter`/`DATE_GROUP_ORDER` above,
 * which the Archives page still uses as-is (calendar-boundary buckets: the
 * actual Sun–Sat week, the actual calendar month). Calendar boundaries make
 * a conversation's bucket depend on what day "today" happens to be, not
 * just on how long ago it was updated — e.g. a chat from 3 days ago could
 * land in "This Year" while a chat from 20 days ago landed in "This Month",
 * simply because "today" sat right after a calendar-month boundary. That's
 * the inconsistency the sidebar was hitting.
 *
 * The sidebar instead uses fixed-width rolling windows — a pure function of
 * elapsed days, never of the calendar. This guarantees, for any "today"
 * whatsoever, forever:
 *   1. Total coverage — every timestamp maps to exactly one bucket.
 *   2. No overlap — buckets are disjoint, contiguous day ranges.
 *   3. Monotonicity — an older conversation is never placed in a
 *      more-recent bucket than a newer one, because bucket assignment is a
 *      non-decreasing step function of "days ago". This can't regress.
 * ---------------------------------------------------------------------- */

/** A bucket unit for the sidebar's fine-grained relative grouping. */
export type RollingDateUnit = "today" | "yesterday" | "week" | "month" | "year" | "decade";

/**
 * Result of bucketing one timestamp. `count` is the "N" in "This N weeks" —
 * set iff `unit` is "week"/"month"/"year"/"decade"; absent for
 * "today"/"yesterday" (enforced by construction: only `getSidebarDateGroup`
 * builds these).
 */
export interface SidebarDateGroupInfo {
  /** Stable, unique key — used as the React key / localStorage collapsed-group id. */
  key: string;
  unit: RollingDateUnit;
  count?: number;
}

/**
 * Fixed-width scales, most-recent first. Each scale covers `days * max`
 * total days before rolling into the next, coarser scale:
 *   week:    7-day buckets,  3 of them (This week / 2 weeks / 3 weeks)  ->   21 days
 *   month:  30-day buckets, 11 of them (This month ... This 11 months) ->  330 days
 *   year:  365-day buckets,  9 of them (This year ... This 9 years)    -> 3285 days
 *   decade: 3650-day buckets, unbounded (This decade, 2 decades, ...)  -> forever
 * The last scale's `max` is Infinity, so every possible age resolves to some
 * bucket — there is no "older"/catch-all fallback, and none is ever needed.
 */
const ROLLING_SCALES: {
  unit: Exclude<RollingDateUnit, "today" | "yesterday">;
  days: number;
  max: number;
}[] = [
  { unit: "week", days: 7, max: 3 },
  { unit: "month", days: 30, max: 11 },
  { unit: "year", days: 365, max: 9 },
  { unit: "decade", days: 3650, max: Infinity },
];

/**
 * Buckets a timestamp into a precise rolling-window group for the sidebar /
 * My Chats page. `now` is read once by the caller (see `groupConversations`)
 * so a whole list is bucketed against one consistent instant, never
 * per-item — pass it explicitly to keep this pure and easy to test.
 */
export function getSidebarDateGroup(
  timestamp: number,
  now: number = Date.now(),
): SidebarDateGroupInfo {
  const diffDays = differenceInCalendarDays(new Date(now), new Date(timestamp));

  if (diffDays <= 0) return { key: "today", unit: "today" };
  if (diffDays === 1) return { key: "yesterday", unit: "yesterday" };

  // Days elapsed since the "yesterday" cutoff — the rolling scales below
  // tile this remainder into disjoint, contiguous ranges with zero gaps.
  let remaining = diffDays - 1;
  for (const scale of ROLLING_SCALES) {
    const scaleSpan = scale.days * scale.max; // Infinity for the decade scale
    if (remaining <= scaleSpan) {
      const count = Math.min(scale.max, Math.ceil(remaining / scale.days));
      return { key: `${scale.unit}-${count}`, unit: scale.unit, count };
    }
    remaining -= scaleSpan;
  }
  // Unreachable: the decade scale's max is Infinity, so the loop above
  // always returns before falling through.
  throw new Error("getSidebarDateGroup: no rolling scale matched");
}

/** A pinned, non-date pseudo-unit shown above every rolling-window group when at least one chat is starred. */
export type SidebarGroupUnit = RollingDateUnit | "starred";

export interface SidebarConversationGroup {
  key: string;
  unit: SidebarGroupUnit;
  /** The "N" in "This N weeks" — present iff `unit` is one of the four rolling units. */
  count?: number;
  items: ConversationMeta[];
}

/** Sort weight per unit — a pure function of the bucket itself, never of insertion order. See `groupConversations`. */
const UNIT_RANK: Record<RollingDateUnit, number> = {
  today: 0,
  yesterday: 1,
  week: 2,
  month: 3,
  year: 4,
  decade: 5,
};

/** Numeric sort key for one date group. Spacing (`* 1000`) leaves room for `count` to never collide across units. */
function groupSortRank(group: { unit: SidebarGroupUnit; count?: number }): number {
  if (group.unit === "starred") return -1; // never actually compared — starred is prepended separately, not sorted in.
  return UNIT_RANK[group.unit] * 1000 + (group.count ?? 0);
}

/**
 * Groups conversation metas for the sidebar / My Chats page. Starred chats
 * are pulled into their own "starred" group pinned above every date group,
 * regardless of age — starring never touches `updatedAt` (see the type's
 * doc comment), so this is purely a display-order concern.
 *
 * Deliberately does not trust the caller's ordering: buckets are sorted by
 * `groupSortRank` (a pure function of the bucket itself, not of insertion
 * order), and each bucket's items are explicitly sorted newest-first by
 * `updatedAt`. This makes the result correct regardless of what order
 * `metas` arrives in.
 */
export function groupConversations(metas: ConversationMeta[]): SidebarConversationGroup[] {
  const now = Date.now();
  const starred = metas.filter((m) => m.starred);
  const rest = metas.filter((m) => !m.starred);

  const buckets = new Map<string, SidebarConversationGroup>();
  for (const meta of rest) {
    const info = getSidebarDateGroup(meta.updatedAt, now);
    const bucket = buckets.get(info.key);
    if (bucket) bucket.items.push(meta);
    else
      buckets.set(info.key, {
        key: info.key,
        unit: info.unit,
        count: info.count,
        items: [meta],
      });
  }

  const dateGroups = [...buckets.values()].sort((a, b) => groupSortRank(a) - groupSortRank(b));
  for (const group of dateGroups) {
    group.items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  starred.sort((a, b) => b.updatedAt - a.updatedAt);

  return starred.length > 0
    ? [{ key: "starred", unit: "starred", items: starred }, ...dateGroups]
    : dateGroups;
}

/**
 * Translated label for a sidebar group header, e.g. "This week" /
 * "This 3 weeks" / "Starred". Pluralization is handled entirely by
 * i18next's CLDR plural rules via the `dateGroup*_one/_two/_few/_many/_other`
 * keys in each locale file — never hand-rolled "s"/no-"s" concatenation, so
 * English/French two-form plurals and Arabic's six-form plurals are each
 * exactly as correct as the translation strings themselves.
 */
export function sidebarDateGroupLabel(
  t: TFunction,
  group: { unit: SidebarGroupUnit; count?: number },
): string {
  switch (group.unit) {
    case "starred":
      return t("agent.starred");
    case "today":
      return t("agent.today");
    case "yesterday":
      return t("agent.yesterday");
    case "week":
      return t("agent.dateGroupWeek", { count: group.count });
    case "month":
      return t("agent.dateGroupMonth", { count: group.count });
    case "year":
      return t("agent.dateGroupYear", { count: group.count });
    case "decade":
      return t("agent.dateGroupDecade", { count: group.count });
  }
}

/** Formats a timestamp as a short relative "ago" label (Today, Yesterday, 2 days ago, 1 week ago, …). */
export function formatChatAgo(timestamp: number, t: TFunction): string {
  const diffDays = differenceInCalendarDays(new Date(), new Date(timestamp));

  if (diffDays <= 0) return t("agent.today");
  if (diffDays === 1) return t("agent.yesterday");
  if (diffDays < 7) return t("agent.agoDays", { count: diffDays });
  if (diffDays < 30) return t("agent.agoWeeks", { count: Math.floor(diffDays / 7) });
  if (diffDays < 365) return t("agent.agoMonths", { count: Math.floor(diffDays / 30) });
  if (diffDays < 3650) return t("agent.agoYears", { count: Math.floor(diffDays / 365) });
  return t("agent.agoDecades", {
    count: Math.max(1, Math.floor(diffDays / 3650)),
  });
}
