import { memo, useEffect } from "react";

const CLICK_CLASS = "msh-btn-clicked";
const OPT_OUT_CLASS = "no-click-effect";

/**
 * Mount once near the app root. Delegates a single document-level
 * pointerdown listener instead of attaching a handler to every button, so
 * it applies to every button on the page (including ones rendered later)
 * with no per-component wiring.
 *
 * Fires on pointerdown (not click) so the bounce starts the instant a
 * button is pressed, and always plays the full fixed keyframe animation
 * (see click-effect.css) rather than tracking how long the button stays
 * pressed.
 *
 * Add the "no-click-effect" class to a <button> (or any ancestor of it,
 * e.g. a tree row wrapper) to opt it out of the bounce entirely.
 */
function ButtonClickEffect() {
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== undefined && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      const button = target?.closest("button");
      if (!button || button.disabled) return;
      if (button.closest(`.${OPT_OUT_CLASS}`)) return;

      // Restart the animation even if it's already mid-play from a rapid
      // re-click, by removing the class and forcing a reflow before
      // re-adding it.
      button.classList.remove(CLICK_CLASS);
      const width = button.offsetWidth;
      const height = button.offsetHeight;
      // Preserve the original bounce up to 5:1. Beyond that, cap horizontal
      // travel to what a 5:1 button of the same height would have.
      const horizontalBounce = width > 0 ? Math.min(1, (height * 5) / width) : 1;
      button.style.setProperty("--msh-btn-click-x", String(horizontalBounce));
      button.classList.add(CLICK_CLASS);
    };

    const onAnimationEnd = (e: AnimationEvent) => {
      if (e.animationName !== "msh-btn-click") return;
      (e.target as HTMLElement).classList.remove(CLICK_CLASS);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("animationend", onAnimationEnd, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("animationend", onAnimationEnd, true);
    };
  }, []);

  return null;
}

export default memo(ButtonClickEffect);
