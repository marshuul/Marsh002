import { AnimatePresence, motion, type PanInfo, useMotionValue, useTransform } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "../../../assets/icons";
import { candyBarState, type MshCandybarItem } from "./candyBarState";
import {
  CANDY_CLOSE_TRANSITION,
  CANDY_OPEN_TRANSITION,
  CANDY_STACK_TRANSITION,
  DRAG_FADE_DISTANCE,
  DRAG_MIN_OPACITY,
  MAX_DRAG_DISTANCE,
  SWIPE_EXIT_DISTANCE,
  SWIPE_OFFSET_THRESHOLD,
  SWIPE_VELOCITY_THRESHOLD,
} from "./candyMotion";

const MAX_STACK_LAYERS = 3;

const RING_SIZE = 30;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const THEME_CLASSES: Record<CandyBarTheme, string> = {
  regular: "bg-[var(--solid)] border border-[var(--border)] text-[var(--black)]",
  colored:
    "bg-[var(--solid)] bg-[linear-gradient(var(--transparency),var(--transparency))] border border-transparent text-[var(--color)]",
  opposite: "bg-[var(--primary)] border border-transparent text-[var(--white)]",
  shiny: "bg-[var(--shiny)] border border-[var(--secondary-hover)] text-[var(--black)]",
};

const STACK_LAYER_CLASS = "bg-[var(--solid)] border border-[var(--border)]";

type CandyBarTheme = MshCandybarItem["theme"];

export default function MshCandybar({ item }: { item: MshCandybarItem }) {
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
  const strokeDashoffset = useTransform(progress, (p) => RING_CIRCUMFERENCE * (1 - p));
  const x = useMotionValue(0);
  const dragOpacity = useTransform(
    x,
    [-DRAG_FADE_DISTANCE, 0, DRAG_FADE_DISTANCE],
    [DRAG_MIN_OPACITY, 1, DRAG_MIN_OPACITY],
  );
  const [paused, setPaused] = useState(false);
  const [exit, setExit] = useState<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const elapsedRef = useRef(0);
  const lastStackCountRef = useRef(stackCount);

  const dismiss = useCallback(() => {
    candyBarState.dismiss(id);
  }, [id]);

  useEffect(() => {
    if (duration == null || !closable || paused) {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      return;
    }

    if (lastStackCountRef.current !== stackCount) {
      lastStackCountRef.current = stackCount;
      elapsedRef.current = 0;
      progress.set(0);
    }
    startRef.current = performance.now() - elapsedRef.current;
    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      elapsedRef.current = elapsed;
      const p = Math.min(1, elapsed / duration);
      progress.set(p);
      if (p >= 1) {
        dismiss();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [paused, duration, closable, dismiss, progress, stackCount]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    const { offset, velocity } = info;
    const passLeft = offset.x < -SWIPE_OFFSET_THRESHOLD || velocity.x < -SWIPE_VELOCITY_THRESHOLD;
    const passRight = offset.x > SWIPE_OFFSET_THRESHOLD || velocity.x > SWIPE_VELOCITY_THRESHOLD;

    if (passLeft) {
      setExit({ x: -SWIPE_EXIT_DISTANCE, y: 0 });
      dismiss();
    } else if (passRight) {
      setExit({ x: SWIPE_EXIT_DISTANCE, y: 0 });
      dismiss();
    }
  };

  return (
    <motion.div
      layout
      drag="x"
      style={{ x }}
      dragElastic={0.15}
      dragConstraints={{ left: -MAX_DRAG_DISTANCE, right: MAX_DRAG_DISTANCE }}
      dragSnapToOrigin
      onDragEnd={handleDragEnd}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      initial={{ opacity: 0, y: 28, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        evictInstant
          ? // Cap-overflow eviction: the store already dropped this bar to
            // make room for a newer one, so vanish immediately instead of
            // running the normal exit animation — otherwise it lingers on
            // screen while the stack has already moved on, which is what
            // made rapid pushes look like they blew past the 3-bar cap.
            { opacity: 0, transition: { duration: 0 } }
          : exit
            ? {
                opacity: 0,
                x: exit.x,
                y: exit.y,
                transition: { duration: 0.22, ease: "easeOut" },
              }
            : {
                opacity: 0,
                y: 12,
                scale: 0.96,
                transition: CANDY_CLOSE_TRANSITION,
              }
      }
      transition={{
        layout: CANDY_STACK_TRANSITION,
        default: CANDY_OPEN_TRANSITION,
      }}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-auto relative w-max max-w-[360px] min-w-[220px] cursor-grab touch-none select-none active:cursor-grabbing max-[500px]:w-full"
    >
      <motion.div
        style={{ opacity: dragOpacity }}
        aria-hidden="true"
        className="hidden pointer-events-none absolute -inset-x-5 -inset-y-6 -z-10 rounded-[36px] bg-[var(--white)]/45 blur-xl max-[500px]:block"
      />
      <AnimatePresence initial={false}>
        {Array.from({ length: decorativeLayers }, (_, i) => {
          const inset = 12 * (i + 1);
          return (
            <motion.div
              key={i}
              aria-hidden="true"
              className={`absolute rounded-[20px] ${STACK_LAYER_CLASS}`}
              style={{ left: inset, right: inset, height: 14, zIndex: -1 - i }}
              initial={{ opacity: 0, bottom: 0 }}
              animate={{ opacity: 1, bottom: -6 * (i + 1) }}
              exit={{ opacity: 0, bottom: 0 }}
              transition={CANDY_STACK_TRANSITION}
            />
          );
        })}
      </AnimatePresence>
      <motion.div
        style={{ opacity: dragOpacity }}
        className={`flex items-center gap-[10px] px-[14px] py-[10px] rounded-[20px] shadow-md ${THEME_CLASSES[theme]}`}
      >
        {icon && <span className="shrink-0 flex items-center justify-center">{icon}</span>}
        <span className="flex-1 text-[14px] font-[500] leading-snug">{message}</span>
        {closable && (
          <button
            type="button"
            onClick={dismiss}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={closeLabel}
            className="group relative shrink-0 grid place-items-center w-[30px] h-[30px] rounded-full outline-none"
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
              width={19}
              height={19}
              className="transition-opacity duration-200 ease-out group-hover:opacity-60"
            />
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}
