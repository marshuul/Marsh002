import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTouchScreen } from "../../hooks/useTouchScreen";
import { cn } from "../../lib/cn";
import { isDocumentRtl } from "../../lib/direction";

type TooltipSide = "top" | "bottom" | "start" | "end" | "left" | "right";

export interface MshTooltipProps {
  /** Short text label. Use `content` for rich content. */
  label?: string;
  content?: ReactNode;
  icon?: ReactNode;
  /** Wrap long text and cap its width at `maxWidth` instead of staying on one line. */
  multiline?: boolean;
  side?: TooltipSide;
  align?: "start" | "center" | "end";
  disabled?: boolean;
  /** Hide the tooltip once the anchor is clicked, until the pointer leaves. */
  closeOnClick?: boolean;
  /** Force the tooltip hidden regardless of hover. */
  forceHide?: boolean;
  /** Allow tap-to-toggle on touch devices (tooltips are hidden on touch by default). */
  touchable?: boolean;
  maxWidth?: number;
  /** Extra distance from the anchor in px. */
  offset?: number;
  /** Delay before showing, in ms. */
  delay?: number;
  /** Controlled visibility. Leave undefined for hover and focus behavior. */
  open?: boolean;
  children: ReactNode;
  className?: string;
  tooltipClassName?: string;
}

const EDGE_GAP = 10;
const BASE_OFFSET = 8;

interface Position {
  top: number;
  left: number;
  origin: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** Resolves the logical `start`/`end` sides to physical ones for the current direction. */
function resolveSide(side: TooltipSide, rtl: boolean): "top" | "bottom" | "left" | "right" {
  if (side === "start") return rtl ? "right" : "left";
  if (side === "end") return rtl ? "left" : "right";
  return side;
}

function computePosition(
  anchor: DOMRect,
  tooltip: { width: number; height: number },
  side: TooltipSide,
  align: "start" | "center" | "end",
  offset: number,
): Position {
  const rtl = isDocumentRtl();
  const resolved = resolveSide(side, rtl);
  const gap = BASE_OFFSET + offset;
  const alignStart = (align === "start") !== rtl;

  if (resolved === "top" || resolved === "bottom") {
    const rawLeft =
      align === "center"
        ? anchor.left + anchor.width / 2 - tooltip.width / 2
        : alignStart
          ? anchor.left
          : anchor.right - tooltip.width;
    const horizontalOrigin = align === "center" ? "center" : alignStart ? "left" : "right";
    return {
      top: resolved === "bottom" ? anchor.bottom + gap : anchor.top - tooltip.height - gap,
      left: clamp(rawLeft, EDGE_GAP, window.innerWidth - tooltip.width - EDGE_GAP),
      origin: `${resolved === "bottom" ? "top" : "bottom"} ${horizontalOrigin}`,
    };
  }

  const rawTop = anchor.top + anchor.height / 2 - tooltip.height / 2;
  return {
    top: clamp(rawTop, EDGE_GAP, window.innerHeight - tooltip.height - EDGE_GAP),
    left: resolved === "right" ? anchor.right + gap : anchor.left - tooltip.width - gap,
    origin: resolved === "right" ? "center left" : "center right",
  };
}

/**
 * Hover and focus tooltip, rendered in a portal so it is never clipped. Picks a side
 * relative to the anchor, clamps itself inside the viewport, and is hidden on touch
 * devices unless `touchable` is set.
 */
export function MshTooltip({
  label,
  content,
  icon,
  multiline = false,
  side = "bottom",
  align = "center",
  disabled = false,
  closeOnClick = false,
  forceHide = false,
  touchable = false,
  maxWidth = 240,
  offset = 0,
  delay = 0,
  open,
  children,
  className = "",
  tooltipClassName = "",
}: MshTooltipProps) {
  const isTouch = useTouchScreen();
  const [mounted, setMounted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [suppressed, setSuppressed] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shown = open ?? hovered;
  const canTapToggle = touchable && isTouch;
  const passthrough = disabled || (isTouch && !touchable);

  useEffect(() => setMounted(true), []);

  const clearTimer = useCallback(() => {
    if (showTimer.current !== null) clearTimeout(showTimer.current);
    showTimer.current = null;
  }, []);
  useEffect(() => clearTimer, [clearTimer]);

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    const tooltip = tooltipRef.current;
    if (!anchor || !tooltip) return;
    setPosition(
      computePosition(
        anchor.getBoundingClientRect(),
        { width: tooltip.offsetWidth, height: tooltip.offsetHeight },
        side,
        align,
        offset,
      ),
    );
  }, [side, align, offset]);

  // Measure right after the tooltip renders so it never flashes at the wrong spot.
  // biome-ignore lint/correctness/useExhaustiveDependencies: label, content and mounted change what is measured
  useLayoutEffect(() => {
    if (shown && mounted) reposition();
  }, [shown, mounted, reposition, label, content]);

  useEffect(() => {
    const tooltip = tooltipRef.current;
    if (!shown || !tooltip) return;
    const observer = new ResizeObserver(reposition);
    observer.observe(tooltip);
    window.addEventListener("resize", reposition);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", reposition);
    };
  }, [shown, reposition]);

  // Hover state can get stuck when the anchor moves or the window loses focus.
  useEffect(() => {
    if (!hovered || open !== undefined) return;
    const anchor = anchorRef.current;
    if (!anchor) return;
    const hide = () => {
      setHovered(false);
      setSuppressed(false);
    };
    const onPointerMove = (event: PointerEvent) => {
      const rect = anchor.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) hide();
    };
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("pointermove", onPointerMove);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("pointermove", onPointerMove);
    };
  }, [hovered, open]);

  useEffect(() => {
    if (!forceHide) return;
    clearTimer();
    setHovered(false);
    setSuppressed(false);
  }, [forceHide, clearTimer]);

  // Tapping elsewhere closes a tap-toggled tooltip.
  useEffect(() => {
    if (!canTapToggle || !hovered) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!anchorRef.current?.contains(event.target as Node)) setHovered(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [canTapToggle, hovered]);

  if (passthrough) {
    return <span className={cn("relative inline-flex shrink-0", className)}>{children}</span>;
  }

  const queueShow = () => {
    clearTimer();
    if (forceHide) return;
    if (delay === 0) return setHovered(true);
    showTimer.current = setTimeout(() => {
      showTimer.current = null;
      setHovered(true);
    }, delay);
  };
  const hide = () => {
    clearTimer();
    setHovered(false);
    setSuppressed(false);
  };

  const visible = shown && position !== null && !forceHide && !(closeOnClick && suppressed);
  const direction = multiline ? "auto" : undefined;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the wrapper only forwards hover and focus from its interactive child
    // biome-ignore lint/a11y/useKeyWithClickEvents: tap-to-toggle is a touch-only enhancement; keyboard users get focus
    <span
      ref={anchorRef}
      className={cn("relative inline-flex shrink-0", className)}
      onMouseEnter={canTapToggle ? undefined : queueShow}
      onMouseLeave={canTapToggle ? undefined : hide}
      onFocus={canTapToggle ? undefined : queueShow}
      onBlur={canTapToggle ? undefined : hide}
      onClick={canTapToggle ? () => setHovered((value) => !value) : undefined}
      onClickCapture={() => closeOnClick && setSuppressed(true)}
    >
      {children}
      {mounted &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            dir={direction}
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? -9999,
              transformOrigin: position?.origin ?? "top center",
              maxWidth: multiline ? maxWidth : undefined,
            }}
            className={cn(
              "pointer-events-none fixed z-[10050] flex items-center gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--solid)] px-2 py-1.5 text-[15px] leading-tight font-medium text-[var(--black)] shadow-md motion-reduce:transition-none",
              visible
                ? "scale-100 opacity-100 transition-opacity duration-300"
                : "scale-[0.96] opacity-0 transition-[opacity,transform] duration-200",
              tooltipClassName,
            )}
          >
            {icon && <span className="flex shrink-0 items-center justify-center">{icon}</span>}
            <span className={multiline ? "text-start" : "whitespace-nowrap"}>
              {content ?? label}
            </span>
          </div>,
          document.body,
        )}
    </span>
  );
}
