import type { ReactNode } from "react";

export type CandyBarTheme = "regular" | "colored" | "opposite" | "shiny";

export interface CandyBarOptions {
  message: string;
  icon?: ReactNode;
  theme?: CandyBarTheme;
  /** Whether the round close button (with its countdown ring) is shown. Default true. */
  closable?: boolean;
  /** ms until auto-dismiss; `null` makes it sticky (manual/swipe dismiss only). Default 2000. */
  duration?: number | null;
  /** Accessible label for the close button. Defaults to the English "Close". */
  closeLabel?: string;
  /**
   * Whether hovering the bar pauses its auto-dismiss countdown. Default
   * true. Set false for a bar triggered from a control that sits where the
   * bar itself renders (e.g. a bottom-right corner button) — the pointer
   * ends up resting on the freshly-mounted bar with no further mousemove to
   * ever fire `mouseleave`, which otherwise pauses it forever.
   */
  pauseOnHover?: boolean;
}

export interface MshCandybarItem {
  id: string;
  message: string;
  icon?: ReactNode;
  theme: CandyBarTheme;
  closable: boolean;
  duration: number | null;
  closeLabel: string;
  pauseOnHover: boolean;
  /** How many times this exact bar (same `message`) has been re-triggered
   *  back-to-back. Drives the decorative "stack" indicator, capped visually
   *  at 3 layers. 1 = no duplicates yet. */
  stackCount: number;
  /** True for exactly one render right before a cap-overflow eviction
   *  removes this item, so `MshCandybar` can render its exit with zero
   *  duration instead of the normal fade — otherwise `AnimatePresence`
   *  plays the full exit animation for an item the store already
   *  considers gone, causing evicted bars to visibly linger/pile up. */
  evictInstant?: boolean;
}

/** Distinct bars visible at once. A push past this instantly evicts the
 *  oldest (no lingering exit animation) — matches a phone notification
 *  stack. Re-sending a bar with the *same* message never counts against
 *  this cap; it just refreshes the existing one (see `show`). */
const MAX_VISIBLE = 3;

let items: MshCandybarItem[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

let nextId = 0;

/**
 * Module-level singleton, so any
 * component anywhere in the tree can push a bar without a Context provider.
 */
export const candyBarState = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },

  getSnapshot(): MshCandybarItem[] {
    return items;
  },

  /**
   * Pushes a new bar (oldest-first order), unless a bar with the exact same
   * `message` is already showing — in that case the existing bar is
   * refreshed in place (duration/timer restarted, `stackCount` bumped) so
   * spamming the same toast never creates duplicates or breaks the cap.
   * Returns the (possibly pre-existing) item's id.
   */
  show(options: CandyBarOptions): string {
    const dupIndex = items.findIndex((i) => i.message === options.message && !i.evictInstant);
    if (dupIndex !== -1) {
      const dup = items[dupIndex];
      const refreshed: MshCandybarItem = {
        ...dup,
        icon: options.icon ?? dup.icon,
        theme: options.theme ?? dup.theme,
        closable: options.closable ?? dup.closable,
        duration: options.duration === undefined ? dup.duration : options.duration,
        closeLabel: options.closeLabel ?? dup.closeLabel,
        pauseOnHover: options.pauseOnHover ?? dup.pauseOnHover,
        stackCount: dup.stackCount + 1,
      };
      items = items.map((i, idx) => (idx === dupIndex ? refreshed : i));
      emit();
      return refreshed.id;
    }

    const id = `candy_${++nextId}`;
    const item: MshCandybarItem = {
      id,
      message: options.message,
      icon: options.icon,
      theme: options.theme ?? "regular",
      closable: options.closable ?? true,
      duration: options.duration === undefined ? 2000 : options.duration,
      closeLabel: options.closeLabel ?? "Close",
      pauseOnHover: options.pauseOnHover ?? true,
      stackCount: 1,
    };

    const active = items.filter((i) => !i.evictInstant);
    if (active.length >= MAX_VISIBLE) {
      const oldest = active[0];
      // Phase 1: flag the oldest for an instant (zero-duration) exit and let
      // that render commit, so AnimatePresence captures `evictInstant: true`
      // as this item's last known props before it disappears.
      items = items.map((i) => (i.id === oldest.id ? { ...i, evictInstant: true } : i));
      emit();
      requestAnimationFrame(() => {
        // Phase 2: actually drop the flagged item and admit the new one.
        items = [...items.filter((i) => i.id !== oldest.id), item];
        emit();
      });
      return id;
    }

    items = [...items, item];
    emit();
    return id;
  },

  dismiss(id: string) {
    if (!items.some((i) => i.id === id)) return;
    items = items.filter((i) => i.id !== id);
    emit();
  },

  clear() {
    if (items.length === 0) return;
    items = [];
    emit();
  },
};
