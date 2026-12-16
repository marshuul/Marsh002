import { useCallback, useSyncExternalStore } from "react";

/**
 * True while the viewport is at or below `maxWidth` — a JS-readable mirror
 * of Tailwind's `max-[Npx]:` variant (`@media (max-width: Npx)`), for cases
 * where the breakpoint has to decide which components render rather than
 * just which classes apply. Backed by matchMedia's own change event rather
 * than a resize listener, so it only re-renders when the boolean actually
 * flips.
 */
export function useMaxViewportWidth(maxWidth: number): boolean {
  const getSnapshot = useCallback(
    () => window.matchMedia(`(max-width: ${maxWidth}px)`).matches,
    [maxWidth],
  );
  const getServerSnapshot = useCallback(() => false, []);
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    [maxWidth],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
