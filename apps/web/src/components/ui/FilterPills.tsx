import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { TopIcon } from "../../assets/icons";
import { useTranslation } from "../../lib/i18n";

export interface FilterPillOption<K extends string = string> {
  key: K;
  label: string;
}

/** Background applied to an active pill. "color" (default) / "transparency" / "primary". */
export type FilterPillsActiveBg = "color" | "transparency" | "primary";

interface FilterPillsProps<K extends string> {
  options: readonly FilterPillOption<K>[];
  isActive: (key: K) => boolean;
  onSelect: (key: K) => void;
  /** Show left/right scroll arrows with edge fades, like SearchFooterPills. Off by default. */
  showArrows?: boolean;
  /** Active pill background style. Defaults to "color". */
  activeBg?: FilterPillsActiveBg;
  className?: string;
}

const ACTIVE_STYLES: Record<FilterPillsActiveBg, string> = {
  color: "bg-[var(--color)] border-[var(--color)] text-[var(--white)]",
  transparency: "bg-[var(--transparency)] border-[var(--transparency)] text-[var(--primary)]",
  primary: "bg-[var(--primary)] border-[var(--primary)] text-[var(--white)]",
};

const INACTIVE_STYLE =
  "bg-[var(--hover)] border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)]";

const DRAG_THRESHOLD = 4;

export default function FilterPills<K extends string>({
  options,
  isActive,
  onSelect,
  showArrows = false,
  activeBg = "color",
  className = "",
}: FilterPillsProps<K>) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";
  const scrollRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);
  const [dragging, setDragging] = useState(false);

  const dragStateRef = useRef({
    active: false,
    moved: false,
    captured: false,
    startX: 0,
    startScrollLeft: 0,
    pointerId: -1,
  });

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setIsScrollable(el.scrollWidth > el.clientWidth + 2);
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const position = isRtl
      ? Math.max(0, Math.min(maxScroll, maxScroll + el.scrollLeft))
      : el.scrollLeft;
    setCanLeft(position > 2);
    setCanRight(position + el.clientWidth < el.scrollWidth - 2);
  }, [isRtl]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    el.addEventListener("scrollend", updateScrollState, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      el.removeEventListener("scrollend", updateScrollState);
      ro.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
  }, [updateScrollState]);

  // Options can change without the container itself resizing (ResizeObserver won't
  // catch that), so re-measure whenever the pill set changes too.
  useEffect(() => {
    updateScrollState();
  }, [options, updateScrollState]);

  const scrollBy = (dir: "left" | "right") => {
    scrollRef.current?.scrollBy({
      left: dir === "left" ? -200 : 200,
      behavior: "smooth",
    });
    let last = -1;
    const poll = () => {
      const el = scrollRef.current;
      if (!el) return;
      if (el.scrollLeft !== last) {
        last = el.scrollLeft;
        updateScrollState();
        rafRef.current = requestAnimationFrame(poll);
      } else {
        updateScrollState();
      }
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(poll);
  };

  // Mouse click-and-drag scrolling. Touch/pen keep native swipe scrolling untouched.
  // Pointer capture is deferred until real movement is seen  -  capturing on every
  // mousedown would retarget the eventual click away from the pill that was pressed,
  // silently breaking plain clicks whenever the row happens to be scrollable.
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !isScrollable) return;
    const el = scrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      captured: false,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      pointerId: e.pointerId,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > DRAG_THRESHOLD) {
      state.moved = true;
      setDragging(true);
      if (!state.captured) {
        el.setPointerCapture(e.pointerId);
        state.captured = true;
      }
    }
    if (state.moved) el.scrollLeft = state.startScrollLeft - dx;
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;
    state.active = false;
    setDragging(false);
    if (state.captured && scrollRef.current?.hasPointerCapture(e.pointerId)) {
      scrollRef.current.releasePointerCapture(e.pointerId);
    }
  };

  // A drag that actually moved the row shouldn't also fire the pill's click.
  const handleClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  // Let a vertical mouse-wheel drive horizontal scroll, like a tab strip.
  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || !isScrollable) return;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY * (isRtl ? -1 : 1);
  };

  const row = (
    <div
      dir={isRtl ? "rtl" : undefined}
      ref={scrollRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onClickCapture={handleClickCapture}
      onWheel={handleWheel}
      className={`flex items-center gap-[6px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden select-none ${
        isScrollable ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
    >
      {options.map(({ key, label }) => {
        const active = isActive(key);
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            className={`rtl:outline-none shrink-0 h-[28px] px-[10px] rounded-[10px] text-[15px] font-[500] border transition-all duration-150 whitespace-nowrap ${
              active ? ACTIVE_STYLES[activeBg] : INACTIVE_STYLE
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  if (!showArrows) {
    return (
      <div dir={isRtl ? "rtl" : "ltr"} className={`w-full ${className}`}>
        {row}
      </div>
    );
  }

  return (
    <div dir="ltr" className={`flex items-center gap-[8px] w-full ${className}`}>
      <button
        type="button"
        onClick={() => scrollBy("left")}
        disabled={!canLeft}
        aria-label={isRtl ? t("search.scrollLeft") : "Scroll left"}
        className={`rtl:outline-none shrink-0 w-[24px] h-[24px] flex items-center justify-center rounded-full transition-all hover:pr-[6px] duration-150 ${
          canLeft
            ? "opacity-100 text-[var(--gray)] hover:text-[var(--text)] cursor-pointer"
            : "opacity-50 text-[var(--gray)] pointer-events-none"
        }`}
      >
        <TopIcon color="var(--black)" width={20} height={20} className="rotate-[-90deg]" />
      </button>

      <div className="relative flex-1 min-w-0">
        {/* Left fade */}
        <div
          className="absolute inset-y-0 left-0 w-[60px] pointer-events-none z-[1]"
          style={{
            opacity: canLeft ? 1 : 0,
            transition: "opacity 200ms ease",
            background: "linear-gradient(to right, var(--solid) 10%, transparent)",
          }}
        />
        {/* Right fade */}
        <div
          className="absolute inset-y-0 right-0 w-[60px] pointer-events-none z-[1]"
          style={{
            opacity: canRight ? 1 : 0,
            transition: "opacity 200ms ease",
            background: "linear-gradient(to left, var(--solid) 10%, transparent)",
          }}
        />
        {row}
      </div>

      <button
        type="button"
        onClick={() => scrollBy("right")}
        disabled={!canRight}
        aria-label={isRtl ? t("search.scrollRight") : "Scroll right"}
        className={`rtl:outline-none shrink-0 w-[24px] h-[24px] flex items-center justify-center rounded-full transition-all hover:pl-[6px] duration-150 ${
          canRight
            ? "opacity-100 text-[var(--gray)] hover:text-[var(--text)] cursor-pointer"
            : "opacity-50 text-[var(--gray)] pointer-events-none"
        }`}
      >
        <TopIcon color="var(--black)" width={20} height={20} className="rotate-[90deg]" />
      </button>
    </div>
  );
}
