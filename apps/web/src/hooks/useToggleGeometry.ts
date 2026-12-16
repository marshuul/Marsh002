import { type RefObject, useLayoutEffect, useRef } from "react";
import {
  calculateToggleGeometry,
  type ToggleDimensions,
  type ToggleGeometry,
} from "../lib/toggleGeometry";

const measurements = new Set<() => void>();
let frame = 0;

export interface ToggleLayout extends ToggleGeometry {
  isRtl: boolean;
  cssWidth: number;
}

// Coalesce resize, mutation and scroll notifications across every toggle.
// There is no permanent animation loop or React render on scrolling.
function scheduleMeasurements(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    for (const measure of measurements) measure();
  });
}

export function useToggleGeometry(
  ref: RefObject<HTMLButtonElement | null>,
  dimensions: ToggleDimensions,
  className?: string,
  onGeometryChange?: RefObject<(() => void) | null>,
): RefObject<ToggleLayout | null> {
  const layout = useRef<ToggleLayout | null>(null);
  const { width, height, thumbWidth, inset, radius } = dimensions;
  useLayoutEffect(() => {
    const button = ref.current;
    if (!button) return;
    const previous = new Map<string, string>();
    const measure = (): void => {
      if (!button.isConnected) return;
      if (button.checkVisibility && !button.checkVisibility({ contentVisibilityAuto: true }))
        return;
      // The shared click bounce deliberately scales the whole button. Measure
      // its settled box at animationend instead of baking that transient scale
      // into the resting thumb geometry or interrupting a drag/spring.
      if (
        button.classList.contains("msh-btn-clicked") &&
        button
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSAnimation &&
              animation.animationName === "msh-btn-click" &&
              animation.playState === "running",
          )
      )
        return;
      const rect = button.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const computed = getComputedStyle(button);
      const viewport = window.visualViewport;
      const cssWidth = parseFloat(computed.width) || width;
      const geometry = calculateToggleGeometry(
        rect,
        {
          width: cssWidth,
          height: parseFloat(computed.height) || height,
          thumbWidth,
          inset,
          radius,
        },
        {
          pixelRatio: window.devicePixelRatio * (viewport?.scale ?? 1),
          offsetLeft: viewport?.offsetLeft ?? 0,
          offsetTop: viewport?.offsetTop ?? 0,
        },
      );
      const isRtl = computed.direction === "rtl";
      let changed = layout.current?.isRtl !== isRtl || layout.current?.cssWidth !== cssWidth;
      for (const key of Object.keys(geometry) as Array<keyof ToggleGeometry>) {
        const value = geometry[key];
        const name = `--toggle-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
        const cssValue = typeof value === "number" ? `${value}px` : value;
        if (previous.get(name) !== cssValue) {
          button.style.setProperty(name, cssValue);
          previous.set(name, cssValue);
          changed = true;
        }
      }
      layout.current = { ...geometry, isRtl, cssWidth };
      if (changed) onGeometryChange?.current?.();
    };
    measurements.add(measure);
    measure();

    const resize = new ResizeObserver(scheduleMeasurements);
    const mutations = new MutationObserver(scheduleMeasurements);
    resize.observe(button);
    // Ancestor resizing/reflow, theme/direction changes and transforms may
    // move a fixed-size switch without resizing the button itself.
    for (let ancestor = button.parentElement; ancestor; ancestor = ancestor.parentElement) {
      resize.observe(ancestor);
      mutations.observe(ancestor, { attributes: true, attributeFilter: ["class", "style", "dir"] });
    }
    let resolution = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const onResolutionChange = (): void => {
      resolution.removeEventListener("change", onResolutionChange);
      resolution = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      resolution.addEventListener("change", onResolutionChange);
      scheduleMeasurements();
    };
    resolution.addEventListener("change", onResolutionChange);
    if (measurements.size === 1) {
      window.addEventListener("resize", scheduleMeasurements);
      window.addEventListener("scroll", scheduleMeasurements, { capture: true, passive: true });
      window.visualViewport?.addEventListener("resize", scheduleMeasurements);
      window.visualViewport?.addEventListener("scroll", scheduleMeasurements);
      document.fonts.addEventListener("loadingdone", scheduleMeasurements);
      window.addEventListener("animationend", scheduleMeasurements, true);
      window.addEventListener("transitionend", scheduleMeasurements, true);
    }
    return () => {
      measurements.delete(measure);
      resize.disconnect();
      mutations.disconnect();
      resolution.removeEventListener("change", onResolutionChange);
      if (!measurements.size) {
        window.removeEventListener("resize", scheduleMeasurements);
        window.removeEventListener("scroll", scheduleMeasurements, true);
        window.visualViewport?.removeEventListener("resize", scheduleMeasurements);
        window.visualViewport?.removeEventListener("scroll", scheduleMeasurements);
        document.fonts.removeEventListener("loadingdone", scheduleMeasurements);
        window.removeEventListener("animationend", scheduleMeasurements, true);
        window.removeEventListener("transitionend", scheduleMeasurements, true);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
  }, [ref, width, height, thumbWidth, inset, radius, className, onGeometryChange]);
  return layout;
}
