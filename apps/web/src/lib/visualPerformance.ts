export interface VisualPerformance {
  reducedEffects: boolean;
  reducedMotion: boolean;
  frameInterval: number;
}

type PerformanceNavigator = Navigator & {
  deviceMemory?: number;
  connection?: EventTarget & { saveData?: boolean };
};

export const SERVER_VISUAL_PERFORMANCE: VisualPerformance = {
  reducedEffects: true,
  reducedMotion: false,
  frameInterval: 1000 / 15,
};

const listeners = new Set<() => void>();
let snapshot = SERVER_VISUAL_PERFORMANCE;
let cleanup: (() => void) | undefined;

function readPerformance(): VisualPerformance {
  const nav = navigator as PerformanceNavigator;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reducedEffects =
    matchMedia("(max-width: 830px), (hover: none) and (pointer: coarse)").matches ||
    (nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 4) ||
    (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) ||
    nav.connection?.saveData === true;
  return { reducedEffects, reducedMotion, frameInterval: 1000 / (reducedEffects ? 15 : 30) };
}

export function getVisualPerformance(): VisualPerformance {
  return snapshot;
}

export function subscribeVisualPerformance(listener: () => void): () => void {
  listeners.add(listener);
  if (!cleanup) {
    const queries = [
      matchMedia("(max-width: 830px), (hover: none) and (pointer: coarse)"),
      matchMedia("(prefers-reduced-motion: reduce)"),
    ];
    const connection = (navigator as PerformanceNavigator).connection;
    const update = () => {
      const next = readPerformance();
      if (
        next.reducedEffects === snapshot.reducedEffects &&
        next.reducedMotion === snapshot.reducedMotion
      )
        return;
      snapshot = next;
      for (const notify of listeners) notify();
    };
    for (const query of queries) query.addEventListener("change", update);
    connection?.addEventListener("change", update);
    update();
    cleanup = () => {
      for (const query of queries) query.removeEventListener("change", update);
      connection?.removeEventListener("change", update);
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      cleanup?.();
      cleanup = undefined;
    }
  };
}

/** Decorative artwork needs CSS-pixel resolution, with a bounded backing store. */
export function decorativePixelRatio(width: number, height: number): number {
  return Math.min(
    1,
    window.devicePixelRatio || 1,
    Math.sqrt(1_000_000 / Math.max(1, width * height)),
  );
}
