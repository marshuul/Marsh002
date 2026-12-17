import {
  isValidElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTouchScreen } from "../../hooks/useTouchScreen";

type TooltipSide = "top" | "bottom" | "start" | "end" | "left" | "right";

interface MshTooltipProps {
  /** Controlled visibility and virtual anchor for cursor-following tooltips. */
  open?: boolean;
  anchorPointRef?: RefObject<{ x: number; y: number } | null>;
  repositionRef?: RefObject<(() => void) | null>;
  label?: string;
  content?: ReactNode;
  icon?: ReactNode;
  multiline?: boolean;
  side?: TooltipSide;
  align?: "start" | "center" | "end";
  disabled?: boolean;

  closeOnClick?: boolean;
  forceHide?: boolean;

  touchable?: boolean;

  maxWidth?: number;
  offset?: number;

  delay?: number;
  children: ReactNode;
  className?: string;
  tooltipClassName?: string;
}

const EDGE_GAP = 10;
const OFFSET = 8;

const ARABIC_LETTER_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_LETTER_RE = /[A-Za-z\u00C0-\u024F]/g;

function getTooltipText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) return node.map(getTooltipText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return getTooltipText(node.props.children);
  }
  return "";
}

function getMultilineDirection(text: string): "rtl" | "ltr" {
  let arabicWords = 0;
  let latinWords = 0;

  for (const word of text.match(/[\p{L}\p{M}]+/gu) ?? []) {
    const arabicLetters = (word.match(ARABIC_LETTER_RE) ?? []).length;
    const latinLetters = (word.match(LATIN_LETTER_RE) ?? []).length;

    if (arabicLetters > latinLetters) arabicWords += 1;
    if (latinLetters > arabicLetters) latinWords += 1;
  }

  return arabicWords > latinWords ? "rtl" : "ltr";
}

export default function MshTooltip({
  open,
  anchorPointRef,
  repositionRef,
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
  children,
  className = "",
  tooltipClassName = "",
}: MshTooltipProps) {
  const isTouchDevice = useTouchScreen();
  const [mounted, setMounted] = useState(false);
  const [localShow, setShow] = useState(false);
  const show = open ?? localShow;
  const positioned = useRef(false);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const [suppressed, setSuppressed] = useState(false);
  const [isAnchorActive, setIsAnchorActive] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipSize = useRef<{ width: number; height: number } | null>(null);
  const showTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    origin: string;
  } | null>(null);

  useEffect(() => {
    if (open === undefined) return;
    const update = (): void => setPortalTarget(document.fullscreenElement ?? document.body);
    update();
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [open === undefined]);

  const updatePosition = useCallback(() => {
    if (!show) return;
    const anchor = anchorRef.current;
    const tooltip = tooltipRef.current;
    if (!anchor || !tooltip) return;

    const rtl = document.documentElement.getAttribute("dir") === "rtl";
    const point = anchorPointRef?.current;
    const anchorRect = point
      ? { left: point.x, right: point.x, top: point.y, bottom: point.y, width: 0, height: 0 }
      : anchor.getBoundingClientRect();
    const tooltipRect = tooltipSize.current ?? {
      width: tooltip.offsetWidth,
      height: tooltip.offsetHeight,
    };

    const resolvedSide =
      side === "start"
        ? rtl
          ? "right"
          : "left"
        : side === "end"
          ? rtl
            ? "left"
            : "right"
          : side;

    let top = 0;
    let left = 0;
    let origin = "top center";
    const horizontalPosition =
      align === "center"
        ? anchorRect.left + anchorRect.width / 2 - tooltipRect.width / 2
        : (align === "start") !== rtl
          ? anchorRect.left
          : anchorRect.right - tooltipRect.width;
    const horizontalOrigin =
      align === "center" ? "center" : (align === "start") !== rtl ? "left" : "right";

    if (resolvedSide === "bottom") {
      top = anchorRect.bottom + OFFSET + offset;
      left = horizontalPosition;
      origin = `top ${horizontalOrigin}`;
      left = Math.min(Math.max(left, EDGE_GAP), window.innerWidth - tooltipRect.width - EDGE_GAP);
    } else if (resolvedSide === "top") {
      top = anchorRect.top - tooltipRect.height - OFFSET - offset;
      left = horizontalPosition;
      origin = `bottom ${horizontalOrigin}`;
      left = Math.min(Math.max(left, EDGE_GAP), window.innerWidth - tooltipRect.width - EDGE_GAP);
    } else if (resolvedSide === "right") {
      top = anchorRect.top + anchorRect.height / 2 - tooltipRect.height / 2;
      left = anchorRect.right + OFFSET + offset;
      origin = "center left";
      top = Math.min(Math.max(top, EDGE_GAP), window.innerHeight - tooltipRect.height - EDGE_GAP);
    } else {
      top = anchorRect.top + anchorRect.height / 2 - tooltipRect.height / 2;
      left = anchorRect.left - tooltipRect.width - OFFSET - offset;
      origin = "center right";
      top = Math.min(Math.max(top, EDGE_GAP), window.innerHeight - tooltipRect.height - EDGE_GAP);
    }

    if (point)
      top = Math.max(EDGE_GAP, Math.min(top, window.innerHeight - tooltipRect.height - EDGE_GAP));
    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
    tooltip.style.transformOrigin = origin;
    if (!positioned.current) {
      positioned.current = true;
      setPos({ top, left, origin });
    }
  }, [show, side, align, offset, anchorPointRef]);

  useLayoutEffect(() => {
    const element = tooltipRef.current;
    if (element) tooltipSize.current = { width: element.offsetWidth, height: element.offsetHeight };
    updatePosition();
  }, [updatePosition, label, content, portalTarget, mounted]);
  useEffect(() => {
    const element = tooltipRef.current;
    if (!show || !element) return;
    const observer = new ResizeObserver(() => {
      tooltipSize.current = { width: element.offsetWidth, height: element.offsetHeight };
      updatePosition();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [show, mounted, portalTarget, updatePosition]);
  useLayoutEffect(() => {
    if (!repositionRef) return;
    repositionRef.current = updatePosition;
    return () => {
      if (repositionRef.current === updatePosition) repositionRef.current = null;
    };
  }, [repositionRef, updatePosition]);

  useEffect(() => {
    if (!show || open !== undefined) return;
    const anchor = anchorRef.current;
    if (!anchor) return;

    const hide = () => {
      setShow(false);
      setSuppressed(false);
    };

    const checkPointer = (e: PointerEvent) => {
      const rect = anchor.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) hide();
    };

    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("pointermove", checkPointer);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("pointermove", checkPointer);
    };
  }, [show, open]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const clearShowTimeout = () => {
    if (showTimeoutRef.current !== null) {
      clearTimeout(showTimeoutRef.current);
      showTimeoutRef.current = null;
    }
  };

  const queueShow = () => {
    clearShowTimeout();
    if (forceHide) return;
    if (delay === 0) {
      setShow(true);
      return;
    }
    showTimeoutRef.current = setTimeout(() => {
      showTimeoutRef.current = null;
      setShow(true);
    }, delay);
  };

  useEffect(() => {
    if (forceHide) {
      clearShowTimeout();
      setShow(false);
      setSuppressed(false);
      return;
    }
    if (isAnchorActive) queueShow();
  }, [forceHide, isAnchorActive, delay]);

  useEffect(
    () => () => {
      clearShowTimeout();
    },
    [],
  );

  const canTapToggle = touchable && isTouchDevice;

  useEffect(() => {
    if (!canTapToggle || !show) return;
    const onPointerDown = (e: PointerEvent) => {
      if (anchorRef.current?.contains(e.target as Node)) return;
      setShow(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [canTapToggle, show]);

  if (disabled || (isTouchDevice && !touchable)) {
    return <span className={`relative inline-flex shrink-0 ${className}`}>{children}</span>;
  }

  const hidden = forceHide || (closeOnClick && suppressed);
  const visible = show && pos && !hidden;
  const tooltipText = getTooltipText(content ?? label);
  const multilineDirection = multiline ? getMultilineDirection(tooltipText) : undefined;

  return (
    <span
      ref={anchorRef}
      className={`relative inline-flex shrink-0 ${className}`}
      onMouseEnter={
        canTapToggle
          ? undefined
          : () => {
              setIsAnchorActive(true);
              queueShow();
            }
      }
      onMouseLeave={
        canTapToggle
          ? undefined
          : () => {
              setIsAnchorActive(false);
              clearShowTimeout();
              setShow(false);
              setSuppressed(false);
            }
      }
      onFocus={
        canTapToggle
          ? undefined
          : () => {
              setIsAnchorActive(true);
              queueShow();
            }
      }
      onBlur={
        canTapToggle
          ? undefined
          : () => {
              setIsAnchorActive(false);
              clearShowTimeout();
              setShow(false);
              setSuppressed(false);
            }
      }
      onClick={canTapToggle ? () => setShow((v) => !v) : undefined}
      onClickCapture={() => {
        if (closeOnClick) setSuppressed(true);
      }}
    >
      {children}
      {mounted &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            data-touchable={touchable || undefined}
            dir={multilineDirection}
            style={{
              top: pos ? pos.top : 0,
              left: pos ? pos.left : -9999,
              transformOrigin: pos?.origin ?? "top center",
              maxWidth: multiline ? maxWidth : undefined,
            }}
            className={`fixed z-[10050] flex items-center gap-[6px] bg-[var(--solid)] border border-[var(--border)] text-[var(--black)] shadow-md px-[8px] py-[6px] rounded-[12px] text-[15px] font-[500] leading-tight pointer-events-none motion-reduce:transition-none ${
              visible
                ? "opacity-100 scale-100 transition-opacity duration-300 ease"
                : "opacity-0 scale-[0.96] transition-[opacity,transform] duration-200 ease"
            } ${tooltipClassName}`}
          >
            {icon && <span className="shrink-0 flex items-center justify-center">{icon}</span>}
            <span
              className={
                multiline
                  ? `text-start ${multilineDirection === "rtl" ? "font-tajawal" : ""}`
                  : "whitespace-nowrap"
              }
            >
              {content ?? label}
            </span>
          </div>,
          portalTarget ?? document.fullscreenElement ?? document.body,
        )}
    </span>
  );
}
