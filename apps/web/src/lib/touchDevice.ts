/**
 * Single source of truth for "is this a touch device".
 *
 * Starts from a media-query guess (coarse pointer or no hover), then latches to `true` the
 * moment a real touch event is seen, because hybrid devices (a touchscreen laptop) can report
 * `hover: hover` while still being used with a finger.
 */

function guessTouchDevice(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia("(hover: none)").matches || window.matchMedia("(pointer: coarse)").matches)
  );
}

let isTouch = guessTouchDevice();
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener(
    "touchstart",
    () => {
      if (isTouch) return;
      isTouch = true;
      for (const notify of listeners) notify();
    },
    { once: true, passive: true, capture: true },
  );
}

export function isTouchDevice(): boolean {
  return isTouch;
}

export function subscribeTouchDevice(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
