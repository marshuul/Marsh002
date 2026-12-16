import { useCallback, useRef, useState } from "react";

/** True while the settings area itself is narrow, so resizing the chat sidebar counts too. */
export function useCompactSettings() {
  const [compact, setCompact] = useState<boolean | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const viewportRef = useCallback((element: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!element) return;
    const measure = (width: number) => setCompact(width < 768);
    measure(element.getBoundingClientRect().width);
    observer.current = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.current.observe(element);
  }, []);

  return { compact, viewportRef };
}
