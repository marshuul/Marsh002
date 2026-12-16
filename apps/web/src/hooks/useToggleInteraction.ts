import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";
import { useLayoutEffect, useMemo, useRef } from "react";
import type { ToggleLayout } from "./useToggleGeometry";

interface ToggleInteractionOptions {
  buttonRef: RefObject<HTMLButtonElement | null>;
  thumbRef: RefObject<HTMLSpanElement | null>;
  layoutRef: RefObject<ToggleLayout | null>;
  geometryChangeRef: RefObject<(() => void) | null>;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

interface ToggleDrag {
  pointerId: number;
  startX: number;
  startY: number;
  from: number;
  scale: number;
  direction: number;
  travel: number;
  dragging: boolean;
  clientX: number;
}

const DRAG_THRESHOLD = 3;
const SPRING_EASING = "cubic-bezier(0.22, 1.32, 0.36, 1)";

export function useToggleInteraction({
  buttonRef,
  thumbRef,
  layoutRef,
  geometryChangeRef,
  checked,
  disabled,
  onCheckedChange,
}: ToggleInteractionOptions) {
  const latest = useRef({ checked, disabled, onCheckedChange });
  useLayoutEffect(() => {
    latest.current = { checked, disabled, onCheckedChange };
  }, [checked, disabled, onCheckedChange]);

  const controller = useMemo(() => {
    let gesture: ToggleDrag | null = null;
    let animation: Animation | null = null;
    let position = 0;
    let moveFrame = 0;
    let commitFrame = 0;
    let suppressClick = false;
    let lastChecked = latest.current.checked;
    let reducedMotion: MediaQueryList | null = null;

    const endpoint = (): number => {
      const layout = layoutRef.current;
      return layout && latest.current.checked
        ? (layout.checkedStart - layout.insetX) * (layout.isRtl ? -1 : 1)
        : 0;
    };
    const stopAnimation = (): void => {
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
        animation = null;
      }
    };
    const visualPosition = (): number => {
      const thumb = thumbRef.current;
      // Read an interrupted animation once, never on each drag frame.
      if (animation && thumb) return new DOMMatrixReadOnly(getComputedStyle(thumb).transform).m41;
      return position;
    };
    const settle = (animate = true): void => {
      const thumb = thumbRef.current;
      const from = animate ? visualPosition() : endpoint();
      const to = endpoint();
      stopAnimation();
      thumb?.style.removeProperty("transform");
      position = to;
      if (
        !thumb ||
        !animate ||
        reducedMotion?.matches ||
        Math.abs(from - to) < 0.01 ||
        typeof thumb.animate !== "function"
      )
        return;
      // Native transform animation runs on the compositor. No spring loop,
      // layout animation, permanent will-change layer or frame-by-frame React.
      const next = thumb.animate(
        [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
        { duration: 320, easing: SPRING_EASING },
      );
      animation = next;
      next.onfinish = () => {
        if (animation === next) animation = null;
      };
    };
    const clearGesture = (): void => {
      const current = gesture;
      gesture = null;
      cancelAnimationFrame(moveFrame);
      moveFrame = 0;
      buttonRef.current?.removeAttribute("data-dragging");
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      const button = buttonRef.current;
      if (current && button?.hasPointerCapture(current.pointerId))
        button.releasePointerCapture(current.pointerId);
    };
    const cancel = (animate = true, suppressPending = true): void => {
      if (gesture && (gesture.dragging || suppressPending)) suppressClick = true;
      clearGesture();
      cancelAnimationFrame(commitFrame);
      commitFrame = 0;
      settle(animate);
    };
    const onBlur = (): void => cancel();
    const onVisibilityChange = (): void => {
      if (document.hidden) cancel(false);
    };
    const onReducedMotionChange = (): void => {
      if (reducedMotion?.matches && !gesture) settle(false);
    };
    const paintDrag = (): void => {
      moveFrame = 0;
      if (!gesture) return;
      const logical = Math.max(
        0,
        Math.min(
          gesture.travel,
          gesture.from * gesture.direction +
            ((gesture.clientX - gesture.startX) / gesture.scale) * gesture.direction,
        ),
      );
      position = logical * gesture.direction;
      if (thumbRef.current) thumbRef.current.style.transform = `translateX(${position}px)`;
    };

    return {
      mount(): void {
        reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
        reducedMotion.addEventListener("change", onReducedMotionChange);
        position = endpoint();
      },
      dispose(): void {
        clearGesture();
        cancelAnimationFrame(commitFrame);
        commitFrame = 0;
        stopAnimation();
        thumbRef.current?.style.removeProperty("transform");
        reducedMotion?.removeEventListener("change", onReducedMotionChange);
      },
      geometryChanged(): void {
        cancel(false, false);
      },
      sync(): void {
        if (latest.current.disabled) cancel(false);
        else if (lastChecked !== latest.current.checked) {
          if (gesture) suppressClick = true;
          clearGesture();
          cancelAnimationFrame(commitFrame);
          commitFrame = 0;
          settle();
        }
        lastChecked = latest.current.checked;
      },
      handlers: {
        onPointerDown(event: PointerEvent<HTMLButtonElement>): void {
          const layout = layoutRef.current;
          if (
            latest.current.disabled ||
            !event.isPrimary ||
            event.button !== 0 ||
            !layout ||
            gesture
          )
            return;
          const travel = layout.checkedStart - layout.insetX;
          if (travel <= 0) return;
          suppressClick = false;
          cancelAnimationFrame(commitFrame);
          commitFrame = 0;
          position = visualPosition();
          stopAnimation();
          const direction = layout.isRtl ? -1 : 1;
          position = Math.max(0, Math.min(travel, position * direction)) * direction;
          const button = event.currentTarget;
          const scale = button.getBoundingClientRect().width / layout.cssWidth;
          gesture = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            from: position,
            scale,
            direction,
            travel,
            dragging: false,
            clientX: event.clientX,
          };
          if (thumbRef.current) thumbRef.current.style.transform = `translateX(${position}px)`;
          button.setPointerCapture(event.pointerId);
          window.addEventListener("blur", onBlur);
          document.addEventListener("visibilitychange", onVisibilityChange);
        },
        onPointerMove(event: PointerEvent<HTMLButtonElement>): void {
          if (!gesture || gesture.pointerId !== event.pointerId) return;
          const dx = event.clientX - gesture.startX;
          const dy = event.clientY - gesture.startY;
          if (!gesture.dragging) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_THRESHOLD) return;
            if (Math.abs(dy) > Math.abs(dx)) {
              cancel();
              return;
            }
            gesture.dragging = true;
            event.currentTarget.setAttribute("data-dragging", "true");
          }
          event.preventDefault();
          gesture.clientX = event.clientX;
          if (!moveFrame) moveFrame = requestAnimationFrame(paintDrag);
        },
        onPointerUp(event: PointerEvent<HTMLButtonElement>): void {
          if (!gesture || gesture.pointerId !== event.pointerId) return;
          const current = gesture;
          if (current.dragging) {
            cancelAnimationFrame(moveFrame);
            moveFrame = 0;
            current.clientX = event.clientX;
            paintDrag();
          }
          clearGesture();
          if (!current.dragging) {
            settle();
            return;
          }
          suppressClick = true;
          const next = position * current.direction >= current.travel / 2;
          if (next !== latest.current.checked) {
            // A controlled parent may decline the change. Settle to its actual
            // value next frame if no checked update arrives before then.
            commitFrame = requestAnimationFrame(() => {
              commitFrame = 0;
              settle();
            });
            latest.current.onCheckedChange(next);
          } else settle();
        },
        onPointerCancel(event: PointerEvent<HTMLButtonElement>): void {
          if (gesture?.pointerId === event.pointerId) cancel();
        },
        onLostPointerCapture(event: PointerEvent<HTMLButtonElement>): void {
          if (gesture?.pointerId === event.pointerId) cancel();
        },
        onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
          if (event.key === "Escape" && gesture) {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          }
        },
        onClick(event: MouseEvent<HTMLButtonElement>): void {
          if (suppressClick && event.detail !== 0) {
            suppressClick = false;
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (latest.current.disabled) return;
          if (gesture) {
            suppressClick = true;
            clearGesture();
            settle();
          }
          latest.current.onCheckedChange(!latest.current.checked);
        },
      },
    };
  }, [buttonRef, thumbRef, layoutRef]);

  useLayoutEffect(() => {
    controller.mount();
    geometryChangeRef.current = controller.geometryChanged;
    return () => {
      geometryChangeRef.current = null;
      controller.dispose();
    };
  }, [controller, geometryChangeRef]);

  useLayoutEffect(() => {
    controller.sync();
  }, [controller, checked, disabled]);
  return controller.handlers;
}
