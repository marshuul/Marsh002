import { useEffect, useState } from "react";

/** Retain visible content only for its existing exit transition, then release it. */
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
