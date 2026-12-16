import type { PanInfo } from "motion/react";
import {
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLongPressCopy } from "../../hooks/useLongPressCopy";
import { useMshSheetBack } from "../../hooks/useMshSheetBack";
import { watchForSheetDrag } from "../../lib/bottomSheetGesture";
import { getIphoneSafeAreaInsets } from "../../lib/iphoneSafeArea";
import CopiedToast from "./CopiedToast";

/**
 * Shared spring-drag bottom sheet shell  -  the mechanism behind MshModal.tsx's
 * and MshDropdown.tsx's mobile presentations.
 * Owns the portal, backdrop, drag physics, and open/expand/dismiss state
 * machine. Every visual difference between consumers (rounded corners,
 * horizontal inset schedule, drag handle size, backdrop tint, header/footer
 * markup) is left entirely to the caller via className props and content
 * slots  -  this file has no opinion on how any consumer should look.
 */

export interface MshSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** Defaults to the usual backdrop and swipe dismissal. */
  dismissible?: boolean;
  /** External ref when the caller's own logic (e.g. MshModal's focus trap) needs direct access to the sheet element. Falls back to an internal ref. */
  dialogRef?: React.RefObject<HTMLDivElement | null>;

  /** Rounded corners / horizontal inset schedule / shadow  -  full caller control. Background is separate (see below) since it's also used for the trailing filler strip. */
  shellClassName: string;
  /** Background color class, shared by the sheet and the filler strip that covers the gap when the sheet is dragged above its resting position. */
  backgroundClassName: string;
  handleClassName?: string;
  backdropClassName?: string;
  backdropMaxOpacity?: number;
  /** Adds role="dialog"/aria-modal/tabIndex  -  on for MshModal, off for MshDropdown to keep each consumer's existing a11y semantics unchanged. */
  dialogRole?: boolean;
  dialogLabel?: string;

  /**
   * Opens directly at full height (window height minus a small top gap)
   * instead of starting at natural content height with a drag-up-to-expand
   * stage. For panels whose content is designed to fill
   * available height rather than size to itself.
   */
  startExpanded?: boolean;

  header?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
  contentScrollable?: boolean;
  footer?: React.ReactNode;

  /** Extra attributes spread onto the outer portal div  -  e.g. MshDropdown's `data-smart-dropdown-panel` marker, read elsewhere for click-outside detection. */
  portalProps?: React.HTMLAttributes<HTMLDivElement> & {
    [key: `data-${string}`]: string;
  };
}

export const MshSheet: React.FC<MshSheetProps> = ({
  isOpen,
  onClose,
  dismissible = true,
  dialogRef: externalRef,
  shellClassName,
  backgroundClassName,
  handleClassName = "w-[40px] h-[4px] bg-[var(--border)]",
  backdropClassName = "bg-black",
  backdropMaxOpacity = 0.45,
  dialogRole = false,
  dialogLabel,
  portalProps,
  startExpanded = false,
  header,
  children,
  bodyClassName = "",
  contentScrollable = true,
  footer,
}) => {
  useMshSheetBack(isOpen, onClose, dismissible);
  const internalRef = useRef<HTMLDivElement>(null);
  const sheetRef = externalRef ?? internalRef;

  const contentHRef = useRef(300);
  const isFullRef = useRef(false);
  const yAnimRef = useRef<{ stop: () => void } | null>(null);
  const hAnimRef = useRef<{ stop: () => void } | null>(null);
  const hasOpenedRef = useRef(false);
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const longPressCopy = useLongPressCopy(contentScrollRef);
  const gestureCleanupRef = useRef<(() => void) | null>(null);

  const y = useMotionValue(9999);
  const dragControls = useDragControls();
  const prefersReducedMotion = useReducedMotion();

  const openConfig = prefersReducedMotion
    ? ({ type: "tween", duration: 0 } as const)
    : ({
        type: "tween",
        duration: 0.18,
        ease: [0.32, 0.72, 0, 1] as const,
      } as const);

  const closeConfig = prefersReducedMotion
    ? ({ type: "tween", duration: 0 } as const)
    : ({
        type: "tween",
        duration: 0.18,
        ease: [0.4, 0, 1, 1] as const,
      } as const);

  const springConfig = prefersReducedMotion
    ? ({ type: "tween", duration: 0 } as const)
    : ({ type: "spring", stiffness: 340, damping: 36, mass: 0.8 } as const);

  const backdropOpacity = useTransform(y, (currentY) => {
    const h = contentHRef.current || 300;
    if (currentY <= 0) return backdropMaxOpacity;
    if (currentY >= h) return 0;
    return backdropMaxOpacity * (1 - currentY / h);
  });

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    contentHRef.current = el.offsetHeight;
    y.set(el.offsetHeight);
    // Only run once on mount, matching the original MshModal/MshDropdown behavior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snapY = useCallback(
    (targetY: number, onDone?: () => void) => {
      yAnimRef.current?.stop();
      yAnimRef.current = animate(y, targetY, {
        ...springConfig,
        ...(onDone ? { onComplete: onDone } : {}),
      });
    },
    [springConfig, y],
  );

  const goFull = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    hAnimRef.current?.stop();
    isFullRef.current = true;
    el.style.height = `${el.offsetHeight}px`;
    el.style.maxHeight = "none";
    const fullH = window.innerHeight - 20 - getIphoneSafeAreaInsets().top;
    hAnimRef.current = animate(el as HTMLElement, { height: fullH }, springConfig as object) as {
      stop: () => void;
    };
  }, [springConfig, sheetRef]);

  const goContent = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    hAnimRef.current?.stop();
    isFullRef.current = false;
    hAnimRef.current = animate(el as HTMLElement, { height: contentHRef.current }, {
      ...springConfig,
      onComplete: () => {
        if (el && !startExpanded) {
          el.style.height = "auto";
          el.style.maxHeight = "";
        }
      },
    } as object) as { stop: () => void };
  }, [springConfig, sheetRef, startExpanded]);

  useEffect(() => {
    yAnimRef.current?.stop();

    if (isOpen) {
      const firstOpen = !hasOpenedRef.current;
      hasOpenedRef.current = true;
      const el = sheetRef.current;

      if (startExpanded) {
        // No natural "content height" to start from  -  go straight to the
        // final pixel height before the open animation runs, so percentage
        // ("h-full") content inside resolves correctly from the first frame.
        const fullH = window.innerHeight - 20 - getIphoneSafeAreaInsets().top;
        contentHRef.current = fullH;
        isFullRef.current = true;
        if (el) {
          el.style.maxHeight = "none";
          el.style.height = `${fullH}px`;
        }
        if (firstOpen) y.set(fullH);
      } else if (firstOpen) {
        isFullRef.current = false;
        const h = el?.offsetHeight ?? contentHRef.current;
        contentHRef.current = h;
        y.set(h);
      }

      yAnimRef.current = animate(y, 0, openConfig);
    } else if (hasOpenedRef.current) {
      gestureCleanupRef.current?.();
      gestureCleanupRef.current = null;
      const el = sheetRef.current;
      if (el && !startExpanded) {
        el.style.height = "auto";
        el.style.maxHeight = "";
      }
      isFullRef.current = false;
      const h = contentHRef.current;
      yAnimRef.current = animate(y, h, {
        ...closeConfig,
        onComplete: onClose,
      });
    }
    // A new target must continue from the current position. Cancel the old
    // completion callback as well, so it cannot close a reopened sheet.
    return () => {
      yAnimRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const el = sheetRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!isFullRef.current) contentHRef.current = el.offsetHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, sheetRef]);

  useEffect(() => {
    if (!isOpen || document.documentElement.dataset.iphone !== "true") return;
    const updateExpandedHeight = () => {
      const el = sheetRef.current;
      if (!el || !isFullRef.current) return;
      hAnimRef.current?.stop();
      const fullH = window.innerHeight - 20 - getIphoneSafeAreaInsets().top;
      el.style.height = `${fullH}px`;
      if (startExpanded) contentHRef.current = fullH;
    };
    window.addEventListener("resize", updateExpandedHeight);
    return () => window.removeEventListener("resize", updateExpandedHeight);
  }, [isOpen, sheetRef, startExpanded]);

  const onDragEnd = useCallback(
    (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      gestureCleanupRef.current?.();
      gestureCleanupRef.current = null;
      const vel = info.velocity.y;
      const currentY = y.get();
      const h = sheetRef.current?.offsetHeight ?? contentHRef.current;

      if (!dismissible) {
        if (isFullRef.current && (vel > 500 || currentY > h * 0.3)) goContent();
        else if (!isFullRef.current && vel < -300) goFull();
        snapY(0);
        return;
      }

      if (isFullRef.current) {
        if (vel > 1200) {
          // Strong flick down from full  -  dismiss outright, skip the half state.
          goContent();
          snapY(contentHRef.current, onClose);
        } else if (vel > 500 || currentY > h * 0.3) {
          goContent();
          snapY(0);
        } else {
          snapY(0);
        }
      } else {
        if (vel < -300) {
          goFull();
          snapY(0);
        } else if (vel > 400 || currentY > contentHRef.current * 0.4) {
          snapY(contentHRef.current, onClose);
        } else {
          snapY(0);
        }
      }
    },
    [dismissible, goContent, goFull, snapY, onClose, sheetRef, y],
  );

  const onSheetPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      const root = sheetRef.current;
      if (!root) return;
      gestureCleanupRef.current?.();
      gestureCleanupRef.current = watchForSheetDrag(e, root, (nativeEvent) => {
        dragControls.start(nativeEvent);
      });
    },
    [dragControls, sheetRef],
  );

  useEffect(
    () => () => {
      yAnimRef.current?.stop();
      hAnimRef.current?.stop();
    },
    [],
  );

  useEffect(
    () => () => {
      gestureCleanupRef.current?.();
      gestureCleanupRef.current = null;
    },
    [isOpen],
  );

  if (typeof document === "undefined") return null;
  const isInitiallyClosed = !isOpen && !hasOpenedRef.current;
  return createPortal(
    <div
      {...portalProps}
      {...(!isOpen ? { inert: true as unknown as boolean } : {})}
      aria-hidden={!isOpen || undefined}
      className={`fixed inset-0 z-[10000] isolate${!isOpen ? " pointer-events-none" : ""}${isInitiallyClosed ? " invisible" : ""}`}
    >
      {/* Backdrop */}
      <motion.div
        className={`absolute inset-0 ${backdropClassName}`}
        style={{
          opacity: backdropOpacity,
          willChange: "opacity",
          contain: "paint",
        }}
        onMouseDown={() => {
          if (dismissible) snapY(contentHRef.current, onClose);
        }}
      />

      {/* Sheet */}
      <motion.div
        ref={sheetRef}
        {...(dialogRole
          ? { role: "dialog", "aria-modal": true, "aria-label": dialogLabel, tabIndex: -1 }
          : {})}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 10000 }}
        dragElastic={{ top: 0.15, bottom: 0 }}
        dragMomentum={false}
        onDragEnd={onDragEnd}
        onPointerDown={onSheetPointerDown}
        style={{
          y,
          willChange: "transform",
          transform: "translateZ(0)",
          touchAction: "auto",
          backfaceVisibility: "hidden",
          contain: "layout",
        }}
        className={`fixed bottom-0 [app-region:no-drag] ml-[var(--sal)] mr-[var(--sar)] flex flex-col outline-none shadow-2xl ${backgroundClassName} ${shellClassName}`}
      >
        {/* Drag handle */}
        <div
          className="flex justify-center pt-[10px] pb-[6px] shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
          aria-hidden="true"
        >
          <div className={`rounded-full ${handleClassName}`} />
        </div>

        {header}

        {/* Scrollable body */}
        <div
          ref={contentScrollRef}
          onPointerDown={longPressCopy.onPointerDown}
          className={`bottom-sheet-content flex-1 min-h-0 ${contentScrollable ? "overflow-y-auto" : "overflow-hidden"} overscroll-contain ${bodyClassName}`}
        >
          {children}
        </div>

        {footer}

        {/* Fills the gap when the sheet is dragged above its resting position */}
        <div
          className={`absolute bottom-0 inset-x-0 h-[120px] translate-y-full ${backgroundClassName}`}
          aria-hidden="true"
        />
      </motion.div>
      <CopiedToast toast={longPressCopy.toast} onDone={longPressCopy.dismissToast} />
    </div>,
    document.body,
  );
};
