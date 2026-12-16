import { type PointerEvent, type ReactNode, useCallback, useLayoutEffect, useRef } from "react";

/** Hovering within this many px of the top or bottom edge scrolls the list. */
const EDGE_HEIGHT = 16;
const HOVER_DELAY_MS = 120;
const SCROLL_SPEED = 0.36;

/** Scrolling list for a dropdown: hidden scrollbar, with hover-at-the-edge auto-scroll. */
interface MshDropdownScrollAreaProps {
  open: boolean;
  children: ReactNode;
  contentClassName?: string;
  viewportClassName?: string;
}

export function MshDropdownScrollArea({
  open,
  children,
  contentClassName = "",
  viewportClassName = "",
}: MshDropdownScrollAreaProps) {
  const frameRef = useRef(0);
  const directionRef = useRef<-1 | 0 | 1>(0);

  const stopHoverScroll = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    directionRef.current = 0;
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    window.addEventListener("blur", stopHoverScroll);
    return () => {
      window.removeEventListener("blur", stopHoverScroll);
      stopHoverScroll();
    };
  }, [open, stopHoverScroll]);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!open || event.pointerType !== "mouse" || event.buttons) return;
    const viewport = event.currentTarget;
    const bounds = viewport.getBoundingClientRect();
    const edge = Math.min(EDGE_HEIGHT, bounds.height / 3);
    const canScrollUp = viewport.scrollTop > 1;
    const canScrollDown = viewport.scrollTop < viewport.scrollHeight - viewport.clientHeight - 1;
    const direction =
      event.clientY - bounds.top <= edge && canScrollUp
        ? -1
        : bounds.bottom - event.clientY <= edge && canScrollDown
          ? 1
          : 0;
    if (direction === directionRef.current) return;
    stopHoverScroll();
    if (!direction) return;

    directionRef.current = direction;
    let previousTime = performance.now() + HOVER_DELAY_MS;
    const scroll = (now: number) => {
      if (now > previousTime) {
        const previousTop = viewport.scrollTop;
        const distance = Math.max(1, Math.min(now - previousTime, 32) * SCROLL_SPEED);
        viewport.scrollBy({ top: direction * distance, behavior: "instant" });
        if (viewport.scrollTop === previousTop) {
          stopHoverScroll();
          return;
        }
        previousTime = now;
      }
      frameRef.current = requestAnimationFrame(scroll);
    };
    frameRef.current = requestAnimationFrame(scroll);
  };

  return (
    <div
      data-msh-dropdown-scroll=""
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${viewportClassName}`}
      onPointerEnter={onPointerMove}
      onPointerMove={onPointerMove}
      onPointerLeave={stopHoverScroll}
      onPointerDown={stopHoverScroll}
      onPointerCancel={stopHoverScroll}
      onWheel={stopHoverScroll}
    >
      <div className={contentClassName}>{children}</div>
    </div>
  );
}
