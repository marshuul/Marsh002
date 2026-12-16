/**
 * Single source of truth for "is this a touch device" across the whole app.
 * Tooltips (and anything else that should never show on touch) must key off
 * this — do not add another ad-hoc touch-detection check anywhere else.
 *
 * Starts from a media-query guess (coarse pointer / no hover), then latches
 * permanently to `true` the moment a real touch event is observed, since a
 * hybrid device (e.g. a touchscreen laptop) can report `hover: hover` while
 * still being poked with a finger.
 */

const query = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(hover: none)").matches || window.matchMedia("(pointer: coarse)").matches);

let isTouch = query();

const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener(
    "touchstart",
    () => {
      if (!isTouch) {
        isTouch = true;
        listeners.forEach((fn) => fn());
      }
    },
    { once: true, passive: true, capture: true },
  );
}

export function isTouchDeviceSync(): boolean {
  return isTouch;
}

export function subscribeTouchDevice(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
