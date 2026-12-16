import { useLayoutEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "../lib/preferences";

/**
 * Reads the correct dark-mode value from localStorage (mirrors applyTheme()
 * logic) WITHOUT touching document.documentElement.classList, which has not
 * been updated yet when a component renders for the first time.
 */
function readIsDark(): boolean {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark") return true;
    if (stored === "light") return false;
    // "system" or absent → respect OS preference
  } catch {
    /* localStorage unavailable */
  }
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

/**
 * Returns a boolean that is true when dark mode is active. Safe to use in
 * any component — the initial value is derived from storage (never from a
 * DOM class that hasn't been applied yet), and every future class change is
 * caught by a MutationObserver set up in useLayoutEffect so the observer is
 * live before any useEffect in the tree can call applyTheme().
 */
export function useIsDark(): boolean {
  // Start from a deterministic value so the first client render matches the
  // server-rendered HTML (which is always generated with no DOM/localStorage,
  // i.e. light). The real preference is read in useLayoutEffect, before the
  // browser paints, so there is no flash and no hydration mismatch.
  const [isDark, setIsDark] = useState(false);

  useLayoutEffect(() => {
    setIsDark(readIsDark());

    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}
