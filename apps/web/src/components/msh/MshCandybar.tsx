import { AnimatePresence, motion, type PanInfo, useMotionValue, useTransform } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "../Icons";
import {
  CLOSE_TRANSITION,
  DRAG_FADE_DISTANCE,
  DRAG_MIN_OPACITY,
  MAX_DRAG_DISTANCE,
  OPEN_TRANSITION,
  STACK_TRANSITION,
  SWIPE_EXIT_DISTANCE,
  SWIPE_OFFSET_THRESHOLD,
  SWIPE_VELOCITY_THRESHOLD,
} from "./candybarMotion";
import { type CandybarItem, type CandybarTheme, candybar } from "./candybarStore";

const MAX_STACK_LAYERS = 3;

const RING_SIZE = 30;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const THEME_CLASSES: Record<CandybarTheme, string> = {
  regular: "bg-[var(--solid)] border border-[var(--border)] text-[var(--black)]",
  colored:
    "bg-[var(--solid)] bg-[linear-gradient(var(--transparency),var(--transparency))] border border-transparent text-[var(--color)]",
  opposite: "bg-[var(--primary)] border border-transparent text-[var(--white)]",
  shiny: "bg-[var(--shiny)] border border-[var(--secondary-hover)] text-[var(--black)]",
};

/**
 * One notification bar: swipe sideways to dismiss, a ring counts down to auto-dismiss,
 * hovering pauses the countdown, and repeated identical messages stack as a layered hint.
 */
export function MshCandybar({ item }: { item: CandybarItem }) {
  const {
    id,
    message,
    icon,
    theme,
    closable,
    duration,
    closeLabel,
    stackCount,
    evictInstant,
    pauseOnHover,
  } = item;
  const decorativeLayers = Math.min(Math.max(stackCount - 1, 0), MAX_STACK_LAYERS);

  const progress = useMotionValue(0);
  const strokeDashoffset = useTransform(progress, (value) => RING_CIRCUMFERENCE * (1 - value));
  const x = useMotionValue(0);
  const dragOpacity = useTransform(
    x,
    [-DRAG_FADE_DISTANCE, 0, DRAG_FADE_DISTANCE],
    [DRAG_MIN_OPACITY, 1, DRAG_MIN_OPACITY],
  );

  const [paused, setPaused] = useState(false);
  const [swipeExit, setSwipeExit] = useState<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const elapsedRef = useRef(0);
  const lastStackCountRef = useRef(stackCount);

  const dismiss = useCallback(() => candybar.dismiss(id), [id]);

  // Drive the countdown ring and auto-dismiss from a single animation frame loop.
  useEffect(() => {
    if (duration == null || !closable || paused) {
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
      return;
    }
    // A repeated message restarts the countdown.
    if (lastStackCountRef.current !== stackCount) {
      lastStackCountRef.current = stackCount;
      elapsedRef.current = 0;
      progress.set(0);
    }
    startRef.current = performance.now() - elapsedRef.current;
    const tick = (now: number) => {
      elapsedRef.current = now - startRef.current;
      const fraction = Math.min(1, elapsedRef.current / duration);
      progress.set(fraction);
      if (fraction >= 1) return dismiss();
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    };
  }, [paused, duration, closable, dismiss, progress, stackCount]);

  const onDragEnd = (_: unknown, { offset, velocity }: PanInfo) => {
    const left = offset.x < -SWIPE_OFFSET_THRESHOLD || velocity.x < -SWIPE_VELOCITY_THRESHOLD;
    const right = offset.x > SWIPE_OFFSET_THRESHOLD || velocity.x > SWIPE_VELOCITY_THRESHOLD;
    if (!left && !right) return;
    setSwipeExit(left ? -SWIPE_EXIT_DISTANCE : SWIPE_EXIT_DISTANCE);
    dismiss();
  };

  // The store already dropped an evicted bar, so it must vanish immediately instead of
  // lingering through the normal exit while the stack has moved on.
  const exit = evictInstant
    ? { opacity: 0, transition: { duration: 0 } }
    : swipeExit !== null
      ? { opacity: 0, x: swipeExit, transition: { duration: 0.22, ease: "easeOut" as const } }
      : { opacity: 0, y: 12, scale: 0.96, transition: CLOSE_TRANSITION };

  return (
    <motion.div
      layout
      drag="x"
      style={{ x }}
      dragElastic={0.15}
      dragConstraints={{ left: -MAX_DRAG_DISTANCE, right: MAX_DRAG_DISTANCE }}
      dragSnapToOrigin
      onDragEnd={onDragEnd}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      initial={{ opacity: 0, y: 28, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={exit}
      transition={{ layout: STACK_TRANSITION, default: OPEN_TRANSITION }}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-auto relative w-max max-w-[360px] min-w-[220px] cursor-grab touch-none select-none active:cursor-grabbing max-[500px]:w-full"
    >
      <motion.div
        style={{ opacity: dragOpacity }}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-5 -inset-y-6 -z-10 hidden rounded-[36px] bg-[var(--white)]/45 blur-xl max-[500px]:block"
      />
      <AnimatePresence initial={false}>
        {Array.from({ length: decorativeLayers }, (_, index) => (
          <motion.div
            // biome-ignore lint/suspicious/noArrayIndexKey: layers are anonymous and positional
            key={index}
            aria-hidden="true"
            className="absolute rounded-[20px] border border-[var(--border)] bg-[var(--solid)]"
            style={{
              left: 12 * (index + 1),
              right: 12 * (index + 1),
              height: 14,
              zIndex: -1 - index,
            }}
            initial={{ opacity: 0, bottom: 0 }}
            animate={{ opacity: 1, bottom: -6 * (index + 1) }}
            exit={{ opacity: 0, bottom: 0 }}
            transition={STACK_TRANSITION}
          />
        ))}
      </AnimatePresence>
      <motion.div
        style={{ opacity: dragOpacity }}
        className={`flex items-center gap-2.5 rounded-[20px] px-3.5 py-2.5 shadow-md ${THEME_CLASSES[theme]}`}
      >
        {icon && <span className="flex shrink-0 items-center justify-center">{icon}</span>}
        <span className="flex-1 text-[14px] leading-snug font-medium">{message}</span>
        {closable && (
          <button
            type="button"
            onClick={dismiss}
            onPointerDown={(event) => event.stopPropagation()}
            aria-label={closeLabel}
            className="group relative grid size-[30px] shrink-0 place-items-center rounded-full"
          >
            {duration != null && (
              <svg
                width={RING_SIZE}
                height={RING_SIZE}
                className="absolute inset-0 -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth={RING_STROKE}
                  stroke="currentColor"
                  className="opacity-25"
                />
                <motion.circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth={RING_STROKE}
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  style={{ strokeDashoffset }}
                />
              </svg>
            )}
            <CloseIcon
              size={19}
              className="transition-opacity duration-200 ease-out group-hover:opacity-60"
            />
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}
