import { memo, useRef } from "react";
import { useMarqueeAnimation } from "../../hooks/useMarqueeAnimation";
import { detectDirection } from "../../lib/direction";

export interface MshMarqueeTextProps {
  text: string;
  /** Optional cap in px. The viewport also shrinks to the space its parent allows. */
  maxWidth?: number;
  /** Typography, applied identically to both copies of the text. */
  className?: string;
  /** Pause at the start of each lap in ms. Zero means continuous motion. */
  pauseDurationMs?: number;
  speedPxPerSecond?: number;
  gapPx?: number;
  /** Width in px of the edge fade shown while the text overflows. Zero disables it. */
  fadeWidthPx?: number;
  /** Which edges fade when the text overflows. */
  fadeEdges?: "both" | "end";
  /** Set false to stop and reset the text, for example when the row is not hovered. */
  animate?: boolean;
}

function nonNegative(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * Text that loops sideways forever when it does not fit, instead of ending in "...".
 * Text that fits is rendered as normal. Respects `prefers-reduced-motion`, pauses while
 * off-screen or in a hidden tab, and uses the Web Animations API (no per-frame JavaScript).
 */
function MshMarqueeTextImpl({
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
  const dir = detectDirection(text);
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
    className,
  });

  const edge = "rgb(0 0 0 / calc(1 - var(--msh-marquee-fade-opacity, 1)))";
  const mask =
    overflowing && fade > 0
      ? fadeEdges === "end"
        ? `linear-gradient(to ${dir === "rtl" ? "left" : "right"}, black max(calc(100% - ${fade}px), 75%), transparent)`
        : `linear-gradient(to right, ${edge}, black min(${fade}px, 25%), black max(calc(100% - ${fade}px), 75%), ${edge})`
      : undefined;
  const textClassName = `block w-max shrink-0 whitespace-nowrap ${className}`;

  return (
    <div
      ref={viewportRef}
      dir={dir}
      title={text}
      className="relative flex w-fit max-w-full min-w-0 overflow-hidden select-none rtl:text-right"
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
        {/* The duplicate sits exactly one period away so the loop is seamless. */}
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

export const MshMarqueeText = memo(MshMarqueeTextImpl);
