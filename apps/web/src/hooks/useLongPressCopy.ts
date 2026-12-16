import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useRef, useState } from "react";
import { findCopyTarget } from "../lib/bottomSheetGesture";

const LONG_PRESS_MS = 500;
const MOVE_CANCEL_PX = 10;

export interface CopyToast {
  x: number;
  y: number;
  key: number;
}

/**
 * Long-press-to-copy for read-only text inside a bottom sheet, mirroring
 * how native apps let you copy a paragraph/label without it fighting the
 * sheet's own swipe-to-drag gesture: the timer is cancelled the moment the
 * touch moves past a small threshold, so a swipe never triggers a copy and
 * a still hold never starts a drag.
 */
export function useLongPressCopy(rootRef: React.RefObject<HTMLElement | null>) {
  const [toast, setToast] = useState<CopyToast | null>(null);
  const timerRef = useRef<number | null>(null);
  const toastKeyRef = useRef(0);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse") return;
      const root = rootRef.current;
      if (!root) return;
      const copyTarget = findCopyTarget(e.target, root);
      if (!copyTarget) return;

      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;

      const cleanup = () => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onRelease);
        window.removeEventListener("pointercancel", onRelease);
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) cleanup();
      };

      const onRelease = () => cleanup();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onRelease);
      window.addEventListener("pointercancel", onRelease);

      timerRef.current = window.setTimeout(() => {
        cleanup();
        const text = copyTarget.textContent?.trim();
        if (!text || !navigator.clipboard?.writeText) return;
        navigator.clipboard
          .writeText(text)
          .then(() => {
            toastKeyRef.current += 1;
            setToast({ x: startX, y: startY, key: toastKeyRef.current });
          })
          .catch(() => {});
      }, LONG_PRESS_MS);
    },
    [rootRef],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  return { onPointerDown, toast, dismissToast };
}
