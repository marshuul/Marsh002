import { useEffect, useState } from "react";

/**
 * Keeps content mounted for its exit transition after `open` turns false, then releases it.
 * Returns whether the content should currently be rendered.
 */
export function useExitPresence(open: boolean, exitMs = 200): boolean {
  const [retained, setRetained] = useState(open);

  useEffect(() => {
    if (open) {
      setRetained(true);
      return;
    }
    if (!retained) return;
    const timer = window.setTimeout(() => setRetained(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, retained, exitMs]);

  return open || retained;
}
