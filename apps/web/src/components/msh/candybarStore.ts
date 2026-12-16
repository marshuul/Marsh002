import type { ReactNode } from "react";

export type CandybarTheme = "regular" | "colored" | "opposite" | "shiny";

export interface CandybarOptions {
  message: string;
  icon?: ReactNode;
  theme?: CandybarTheme;
  /** Show the round close button (with its countdown ring). Default true. */
  closable?: boolean;
  /** Milliseconds until auto-dismiss. `null` keeps the bar until dismissed. Default 2000. */
  duration?: number | null;
  /** Accessible label for the close button. Default "Close". */
  closeLabel?: string;
  /**
   * Whether hovering pauses the countdown. Default true. Set false for a bar triggered from a
   * control that sits where the bar renders, so the pointer cannot pause it forever.
   */
  pauseOnHover?: boolean;
}

export interface CandybarItem {
  id: string;
  message: string;
  icon?: ReactNode;
  theme: CandybarTheme;
  closable: boolean;
  duration: number | null;
  closeLabel: string;
  pauseOnHover: boolean;
  /** How many times this exact message was re-sent back to back. Drives the stack hint. */
  stackCount: number;
  /** True for one render before an overflow eviction, so the exit can run with zero duration. */
  evictInstant?: boolean;
}

/** Distinct bars visible at once. A push past this instantly evicts the oldest. */
export const MAX_VISIBLE = 3;

let items: CandybarItem[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * A module-level store, so any code can show a bar without a context provider.
 * Render a single `<MshCandybarHost />` near the root to display them.
 */
export const candybar = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getSnapshot(): CandybarItem[] {
    return items;
  },

  /**
   * Shows a bar. Re-sending an identical message refreshes the existing bar (restarting its
   * timer and bumping `stackCount`) instead of creating a duplicate. Returns the bar's id.
   */
  show(options: CandybarOptions): string {
    const duplicate = items.findIndex(
      (item) => item.message === options.message && !item.evictInstant,
    );
    const existing = items[duplicate];
    if (existing) {
      const refreshed: CandybarItem = {
        ...existing,
        icon: options.icon ?? existing.icon,
        theme: options.theme ?? existing.theme,
        closable: options.closable ?? existing.closable,
        duration: options.duration === undefined ? existing.duration : options.duration,
        closeLabel: options.closeLabel ?? existing.closeLabel,
        pauseOnHover: options.pauseOnHover ?? existing.pauseOnHover,
        stackCount: existing.stackCount + 1,
      };
      items = items.map((item, index) => (index === duplicate ? refreshed : item));
      emit();
      return refreshed.id;
    }

    const item: CandybarItem = {
      id: `candybar_${++nextId}`,
      message: options.message,
      icon: options.icon,
      theme: options.theme ?? "regular",
      closable: options.closable ?? true,
      duration: options.duration === undefined ? 2000 : options.duration,
      closeLabel: options.closeLabel ?? "Close",
      pauseOnHover: options.pauseOnHover ?? true,
      stackCount: 1,
    };

    const active = items.filter((candidate) => !candidate.evictInstant);
    const oldest = active[0];
    if (active.length >= MAX_VISIBLE && oldest) {
      // Phase 1: flag the oldest for an instant exit and let that render commit, so the
      // exit animation sees `evictInstant` as its last props.
      items = items.map((candidate) =>
        candidate.id === oldest.id ? { ...candidate, evictInstant: true } : candidate,
      );
      emit();
      // Phase 2: drop it and admit the new one.
      requestAnimationFrame(() => {
        items = [...items.filter((candidate) => candidate.id !== oldest.id), item];
        emit();
      });
      return item.id;
    }

    items = [...items, item];
    emit();
    return item.id;
  },

  dismiss(id: string): void {
    if (!items.some((item) => item.id === id)) return;
    items = items.filter((item) => item.id !== id);
    emit();
  },

  clear(): void {
    if (items.length === 0) return;
    items = [];
    emit();
  },
};
