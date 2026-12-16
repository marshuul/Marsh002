import type { PointerEvent as ReactPointerEvent } from "react";

const EARLY_LEAN_PX = 4;
const SWIPE_INTENT_PX = 10;
const SWIPE_DIRECTION_RATIO = 1.5;
const SCROLL_EDGE_PX = 1;
const CLICK_SUPPRESS_TIMEOUT_MS = 500;

/**
 * Wait for a vertical swipe before starting a sheet drag. Scrollable ancestors
 * of the touched element (including the sheet itself) get first refusal:
 * finger up scrolls toward the end, finger down scrolls toward the start.
 * Once native scrolling wins, it owns this gesture until release. A new swipe
 * at the boundary can expand/collapse/dismiss the sheet without a scroll jump.
 *
 * The shell must allow native touch scrolling. A non-passive touchmove listener
 * blocks it only for boundary swipes owned by the sheet; changing touch-action
 * after pointerdown is too late for real mobile browsers.
 *
 * Taps and horizontal gestures keep their native behavior. data-drag-ignore
 * anywhere on the ancestor path opts out entirely, including on SVG children.
 * Returns cleanup for closing/unmounting a sheet during a pending/active swipe.
 */
export function watchForSheetDrag(
  e: ReactPointerEvent,
  root: HTMLElement,
  onStartDrag: (nativeEvent: PointerEvent) => void,
): () => void {
  if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) {
    return () => {};
  }

  const target = e.target instanceof Element ? e.target : null;
  if (!target || !root.contains(target)) return () => {};
  const scrollables: HTMLElement[] = [];
  let fromFormControl = false;
  let el: Element | null = target;
  while (el) {
    if (el.matches("[data-drag-ignore]")) return () => {};
    if (el.matches('input, textarea, select, [contenteditable="true"]')) {
      fromFormControl = true;
    }
    if (el instanceof HTMLElement) {
      const { overflowY } = window.getComputedStyle(el);
      if (overflowY === "auto" || overflowY === "scroll") {
        scrollables.push(el);
      }
    }
    if (el === root) break;
    el = el.parentElement;
  }

  const pointerId = e.pointerId;
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;

  const canScroll = (dy: number): boolean =>
    scrollables.some((scrollEl) => {
      const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
      if (maxScroll <= SCROLL_EDGE_PX) return false;
      return dy < 0
        ? scrollEl.scrollTop < maxScroll - SCROLL_EDGE_PX
        : scrollEl.scrollTop > SCROLL_EDGE_PX;
    });

  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("touchend", onTouchEnd);
    window.removeEventListener("touchcancel", cleanup);
    window.removeEventListener("blur", cleanup);
  };

  const shouldWatch = (dx: number, dy: number): boolean => {
    if (Math.hypot(dx, dy) <= EARLY_LEAN_PX) return false;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (!canScroll(dy)) return true;
      // Let the browser scroll, including momentum, for the whole gesture.
      cleanup();
    } else if (Math.abs(dx) >= SWIPE_INTENT_PX) {
      cleanup();
    }
    return false;
  };

  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId || dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!shouldWatch(dx, dy)) return;
    ev.preventDefault();
    if (Math.abs(dy) < SWIPE_INTENT_PX || Math.abs(dy) < Math.abs(dx) * SWIPE_DIRECTION_RATIO)
      return;

    dragging = true;
    if (fromFormControl) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) active.blur();
    }
    // A swipe from a control must not activate it on release, even if Motion
    // hasn't crossed its own drag threshold yet after this handoff.
    const suppressClick = (clickEvent: Event) => {
      clickEvent.preventDefault();
      clickEvent.stopPropagation();
    };
    target.addEventListener("click", suppressClick, { capture: true, once: true });
    window.setTimeout(
      () => target.removeEventListener("click", suppressClick, true),
      CLICK_SUPPRESS_TIMEOUT_MS,
    );
    onStartDrag(ev);
  };

  const onTouchMove = (ev: TouchEvent) => {
    if (ev.touches.length !== 1) {
      cleanup();
      return;
    }
    const touch = ev.touches[0];
    if ((dragging || shouldWatch(touch.clientX - startX, touch.clientY - startY)) && ev.cancelable)
      ev.preventDefault();
  };

  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId === pointerId) cleanup();
  };
  const onTouchEnd = (ev: TouchEvent) => {
    if (ev.touches.length === 0) cleanup();
  };

  window.addEventListener("pointermove", onMove, { passive: false });
  window.addEventListener("pointerup", onEnd);
  window.addEventListener("pointercancel", onEnd);
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("touchend", onTouchEnd);
  window.addEventListener("touchcancel", cleanup);
  window.addEventListener("blur", cleanup);
  return cleanup;
}

const COPY_IGNORE_SELECTOR =
  'button, a[href], input, textarea, select, [contenteditable="true"], [role="button"], [data-drag-ignore], [data-copy-ignore]';
const COPYABLE_SELECTOR =
  "p, span, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, label, strong, em, small";

/**
 * Finds the nearest ancestor (up to `root`) that a long-press should copy
 * the text of, or `null` if this touch shouldn't offer a copy at all.
 * Any interactive ancestor along the way (a button, link, form control, or
 * an explicit `data-copy-ignore` opt-out) disqualifies the whole subtree  -
 * e.g. a menu item's label span shouldn't offer "copy" just because it's
 * technically a `<span>`, since its enclosing `<button>` already owns tap
 * behavior for that element.
 */
export function findCopyTarget(target: EventTarget | null, root: HTMLElement): HTMLElement | null {
  let copyCandidate: HTMLElement | null = null;
  let el = target instanceof HTMLElement ? target : null;

  // Single pass, innermost to outermost: an ignore-match anywhere in the
  // chain vetoes unconditionally, even if a copy-candidate was already seen
  // closer to the touch point (e.g. a menu item's <span> label sits inside
  // a <button>  -  the button's ignore-match must still win).
  while (el && el !== root) {
    if (el.matches(COPY_IGNORE_SELECTOR)) {
      return null;
    }
    if (!copyCandidate && el.matches(COPYABLE_SELECTOR) && el.textContent?.trim()) {
      copyCandidate = el;
    }
    el = el.parentElement;
  }

  return copyCandidate;
}
