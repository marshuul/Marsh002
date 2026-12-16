import { type RefObject, useLayoutEffect, useRef, useState } from "react";

interface MarqueeAnimationOptions {
  viewportRef: RefObject<HTMLDivElement | null>;
  trackRef: RefObject<HTMLDivElement | null>;
  copyRef: RefObject<HTMLSpanElement | null>;
  text: string;
  dir: "ltr" | "rtl";
  className: string;
  gap: number;
  fadeEnabled: boolean;
  shouldAnimate?: boolean;
  enabled?: boolean;
  pause: number;
  speed: number;
}

interface MarqueeCycle {
  animation: Animation;
  fadeAnimation?: Animation;
  distance: number;
  travel: number;
  pause: number;
  text: string;
  dir: "ltr" | "rtl";
}

const FADE_OPACITY_PROPERTY = "--msh-marquee-fade-opacity";
let fadeOpacityRegistered = false;

function registerFadeOpacity(): boolean {
  if (fadeOpacityRegistered) return true;
  if (typeof CSS === "undefined" || typeof CSS.registerProperty !== "function") return false;
  try {
    CSS.registerProperty({
      name: FADE_OPACITY_PROPERTY,
      syntax: "<number>",
      inherits: false,
      initialValue: "1",
    });
  } catch (error) {
    // Hot reload can encounter the property's existing document registration.
    if (!(error instanceof DOMException) || error.name !== "InvalidModificationError") throw error;
  }
  fadeOpacityRegistered = true;
  return true;
}

/** Preserve the current displacement when timing or font metrics change. */
function remapTime(cycle: MarqueeCycle, distance: number, travel: number, pause: number): number {
  const time = typeof cycle.animation.currentTime === "number" ? cycle.animation.currentTime : 0;
  const phase = time % (cycle.pause + cycle.travel);
  if (phase < cycle.pause) return Math.min(phase, pause);
  const displacement = ((phase - cycle.pause) / cycle.travel) * cycle.distance;
  return pause + ((displacement % distance) / distance) * travel;
}

export function useMarqueeAnimation({
  viewportRef,
  trackRef,
  copyRef,
  text,
  dir,
  className,
  gap,
  fadeEnabled,
  shouldAnimate = true,
  enabled = true,
  pause,
  speed,
}: MarqueeAnimationOptions): boolean {
  const [overflowing, setOverflowing] = useState(false);
  const cycleRef = useRef<MarqueeCycle | null>(null);
  const reconcileRef = useRef<(() => void) | null>(null);
  const inViewRef = useRef(true);
  const reducedMotionRef = useRef(false);
  const widthsRef = useRef(new WeakMap<Element, number>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: className changes the text metrics, so measurements must be redone
  useLayoutEffect(() => {
    if (!enabled) return;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    const copy = copyRef.current;
    if (!viewport || !track || !copy) return;
    const animateFade = fadeEnabled && pause > 0 && registerFadeOpacity();
    viewport.style.setProperty(FADE_OPACITY_PROPERTY, animateFade ? "0" : "1");

    const reconcile = () => {
      // Computed widths are fractional CSS pixels in the element's own space.
      // Client/scroll widths round to integers; bounding rects include ancestor
      // transforms (such as a floating viewer's scale animation).
      const textWidth =
        widthsRef.current.get(copy) ?? Number.parseFloat(getComputedStyle(copy).width);
      const viewportWidth =
        widthsRef.current.get(viewport) ?? Number.parseFloat(getComputedStyle(viewport).width);
      const hasOverflow = viewportWidth > 0 && textWidth > viewportWidth;
      const needsMotion =
        hasOverflow && !reducedMotionRef.current && typeof track.animate === "function";
      setOverflowing(hasOverflow);

      let cycle = cycleRef.current;
      if (!needsMotion || !shouldAnimate) {
        cycle?.animation.cancel();
        cycle?.fadeAnimation?.cancel();
        cycleRef.current = null;
        if (fadeEnabled) viewport.style.setProperty(FADE_OPACITY_PROPERTY, "1");
        return;
      }

      // The duplicate is positioned exactly one period away, independently of
      // page direction. At the final keyframe it occupies the original's exact
      // home position, so the browser's iteration boundary is visually identical.
      const distance = textWidth + gap;
      const travel = (distance / speed) * 1000;
      const duration = pause + travel;
      const home = { transform: "translateX(0px)", offset: 0 };
      const frames: Keyframe[] = [home];
      if (pause > 0) frames.push({ ...home, offset: pause / duration });
      // Resolve the endpoint from the same CSS box used to position the copy.
      // Serializing a measured width into pixels can lose precision, especially
      // with fractional fonts, display scaling and an animated ancestor.
      frames.push({
        transform: `translateX(calc(${dir === "rtl" ? "100% +" : "-100% -"} ${gap}px))`,
        offset: 1,
      });
      let retimed = false;
      if (!cycle || cycle.text !== text || cycle.dir !== dir) {
        cycle?.animation.cancel();
        cycle?.fadeAnimation?.cancel();
        cycle = {
          animation: track.animate(frames, { duration, iterations: Infinity, easing: "linear" }),
          distance,
          travel,
          pause,
          text,
          dir,
        };
        cycleRef.current = cycle;
        retimed = true;
      } else if (cycle.distance !== distance || cycle.travel !== travel || cycle.pause !== pause) {
        const currentTime = remapTime(cycle, distance, travel, pause);
        const effect = cycle.animation.effect;
        if (effect instanceof KeyframeEffect) {
          effect.setKeyframes(frames);
          effect.updateTiming({ duration });
          cycle.animation.currentTime = currentTime;
        }
        cycle.distance = distance;
        cycle.travel = travel;
        cycle.pause = pause;
        retimed = true;
      }

      if (animateFade && (!cycle.fadeAnimation || retimed)) {
        const fadeDuration = Math.min(250, travel / 4);
        const clearBeforeHome = Math.min(100, travel / 8);
        const fadeFrames: Keyframe[] = [
          { [FADE_OPACITY_PROPERTY]: "0", offset: 0 },
          { [FADE_OPACITY_PROPERTY]: "0", offset: pause / duration, easing: "ease-in-out" },
          { [FADE_OPACITY_PROPERTY]: "1", offset: (pause + fadeDuration) / duration },
          {
            [FADE_OPACITY_PROPERTY]: "1",
            offset: (duration - fadeDuration - clearBeforeHome) / duration,
            easing: "ease-in-out",
          },
          { [FADE_OPACITY_PROPERTY]: "0", offset: (duration - clearBeforeHome) / duration },
          { [FADE_OPACITY_PROPERTY]: "0", offset: 1 },
        ];
        if (!cycle.fadeAnimation) {
          cycle.fadeAnimation = viewport.animate(fadeFrames, { duration, iterations: Infinity });
        } else if (cycle.fadeAnimation.effect instanceof KeyframeEffect) {
          cycle.fadeAnimation.effect.setKeyframes(fadeFrames);
          cycle.fadeAnimation.effect.updateTiming({ duration });
        }
        // The fade shares the text's exact timeline, including retiming and
        // pauses. Only edge alpha changes; text opacity stays fully visible.
        cycle.fadeAnimation.currentTime = cycle.animation.currentTime;
        if (cycle.animation.playState === "paused") {
          cycle.fadeAnimation.pause();
        } else {
          cycle.animation.startTime ??= document.timeline.currentTime;
          cycle.fadeAnimation.startTime = cycle.animation.startTime;
        }
      } else if (!animateFade) {
        cycle.fadeAnimation?.cancel();
        cycle.fadeAnimation = undefined;
      }

      // Pausing keeps the exact position and remaining pause when the component
      // leaves the viewport or the tab becomes hidden. No per-frame JS or timers.
      if (document.hidden || !inViewRef.current) {
        if (cycle.animation.playState !== "paused") {
          cycle.animation.pause();
        }
        cycle.fadeAnimation?.pause();
        if (cycle.fadeAnimation) cycle.fadeAnimation.currentTime = cycle.animation.currentTime;
      } else if (cycle.animation.playState === "paused") {
        const currentTime = Number(cycle.animation.currentTime);
        cycle.animation.play();
        if (cycle.fadeAnimation) {
          cycle.fadeAnimation.play();
          cycle.animation.startTime = Number(document.timeline.currentTime) - currentTime;
          cycle.fadeAnimation.startTime = cycle.animation.startTime;
        }
      }
    };

    reconcileRef.current = reconcile;
    reconcile();
  }, [
    viewportRef,
    trackRef,
    copyRef,
    text,
    dir,
    className,
    gap,
    fadeEnabled,
    enabled,
    shouldAnimate,
    pause,
    speed,
  ]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const viewport = viewportRef.current;
    const copy = copyRef.current;
    if (!viewport || !copy) return;
    const reconcile = () => reconcileRef.current?.();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => {
      reducedMotionRef.current = reducedMotion.matches;
      reconcile();
    };
    updateMotionPreference();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            // ResizeObserver exposes exact layout widths without string rounding or
            // ancestor transforms. Retain those values for timing/config updates too.
            for (const entry of entries) {
              widthsRef.current.set(
                entry.target,
                entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width,
              );
            }
            reconcile();
          })
        : null;
    resizeObserver?.observe(viewport);
    resizeObserver?.observe(copy);
    if (!resizeObserver) window.addEventListener("resize", reconcile);
    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => {
            if (!entry) return;
            inViewRef.current = entry.isIntersecting;
            reconcile();
          })
        : null;
    intersectionObserver?.observe(viewport);
    if (reducedMotion.addEventListener)
      reducedMotion.addEventListener("change", updateMotionPreference);
    else reducedMotion.addListener(updateMotionPreference);
    document.addEventListener("visibilitychange", reconcile);
    document.fonts?.addEventListener?.("loadingdone", reconcile);

    return () => {
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener("resize", reconcile);
      intersectionObserver?.disconnect();
      if (reducedMotion.removeEventListener)
        reducedMotion.removeEventListener("change", updateMotionPreference);
      else reducedMotion.removeListener(updateMotionPreference);
      document.removeEventListener("visibilitychange", reconcile);
      document.fonts?.removeEventListener?.("loadingdone", reconcile);
      cycleRef.current?.animation.cancel();
      cycleRef.current?.fadeAnimation?.cancel();
      cycleRef.current = null;
      reconcileRef.current = null;
      inViewRef.current = true;
      widthsRef.current = new WeakMap();
    };
  }, [viewportRef, copyRef, enabled]);

  return enabled && overflowing;
}
