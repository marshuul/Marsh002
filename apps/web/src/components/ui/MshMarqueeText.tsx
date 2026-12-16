"use client";

import { memo, useRef } from "react";
import { useMarqueeAnimation } from "../../hooks/useMarqueeAnimation";
import { bidiProps } from "../../lib/bidi";

export interface MshMarqueeTextProps {
  text: string;
  /** Optional cap. The viewport also shrinks to the space its parent allows. */
  maxWidth?: number;
  /** Typography applied identically to both copies. */
  className?: string;
  /** Pause at the beginning of each complete lap. Zero means continuous motion. */
  pauseDurationMs?: number;
  speedPxPerSecond?: number;
  gapPx?: number;
  /** Background independent edge fade. Zero disables it. */
  fadeWidthPx?: number;
  /** Which edges fade when the text overflows, respecting its direction. */
  fadeEdges?: "both" | "end";
  /** Set false to stop and reset the text, for example outside hover/focus. */
  animate?: boolean;
}

function nonNegative(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function MarqueeTextImpl({
  text,
  maxWidth,
  className = "",
  pauseDurationMs = 1000,
  speedPxPerSecond = 40,
  gapPx = 24,
  fadeWidthPx = 10,
  fadeEdges = "both",
  animate = true,
}: MshMarqueeTextProps) {
  const { dir, className: fontClassName } = bidiProps(text);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const gap = nonNegative(gapPx, 24);
  const fade = nonNegative(fadeWidthPx, 10);
  const overflowing = useMarqueeAnimation({
    viewportRef,
    trackRef,
    copyRef,
    text,
    dir,
    gap,
    fadeEnabled: fade > 0 && fadeEdges === "both",
    shouldAnimate: animate,
    pause: nonNegative(pauseDurationMs, 1000),
    speed: Number.isFinite(speedPxPerSecond) && speedPxPerSecond > 0 ? speedPxPerSecond : 40,
    className: `${fontClassName} ${className}`,
  });
  const mask =
    overflowing && fade > 0
      ? fadeEdges === "end"
        ? `linear-gradient(to ${dir === "rtl" ? "left" : "right"}, black max(calc(100% - ${fade}px), 75%), transparent)`
        : `linear-gradient(to right, rgb(0 0 0 / calc(1 - var(--marquee-fade-opacity, 1))), black min(${fade}px, 25%), black max(calc(100% - ${fade}px), 75%), rgb(0 0 0 / calc(1 - var(--marquee-fade-opacity, 1))))`
      : undefined;
  const textClassName = `block w-max shrink-0 whitespace-nowrap ${fontClassName} ${className}`;

  return (
    <div
      ref={viewportRef}
      dir={dir}
      title={text}
      className="relative flex w-fit min-w-0 max-w-full overflow-hidden select-none rtl:text-right"
      style={{
        maxWidth: maxWidth === undefined ? "100%" : nonNegative(maxWidth, 0),
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    >
      <span className="sr-only">{text}</span>
      <div
        ref={trackRef}
        aria-hidden="true"
        className="relative flex w-max shrink-0 whitespace-nowrap"
      >
        <span ref={copyRef} className={textClassName}>
          {text}
        </span>
        <span
          className={overflowing ? `absolute top-0 ${textClassName}` : "hidden"}
          style={{ insetInlineStart: `calc(100% + ${gap}px)` }}
        >
          {text}
        </span>
      </div>
    </div>
  );
}

export default memo(MarqueeTextImpl);
