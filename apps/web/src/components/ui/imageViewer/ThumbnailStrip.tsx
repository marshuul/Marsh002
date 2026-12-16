import type { MouseEvent as ReactMouseEvent } from "react";
import { useCallback, useEffect, useRef } from "react";

interface ThumbnailStripProps {
  srcs: string[];
  selectedIndex: number;
  disabled: boolean;
  onSelect: (index: number) => void;
}

const EDGE_ZONE_PX = 44;
const MAX_SCROLL_SPEED = 9;

export default function ThumbnailStrip({
  srcs,
  selectedIndex,
  disabled,
  onSelect,
}: ThumbnailStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollSpeedRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const runAutoScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el || scrollSpeedRef.current === 0) {
      rafRef.current = null;
      return;
    }
    el.scrollTop += scrollSpeedRef.current;
    rafRef.current = requestAnimationFrame(runAutoScroll);
  }, []);

  const handleMouseMove = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const yInEl = e.clientY - rect.top;

      let speed = 0;
      if (yInEl < EDGE_ZONE_PX) {
        speed = -MAX_SCROLL_SPEED * (1 - yInEl / EDGE_ZONE_PX);
      } else if (yInEl > rect.height - EDGE_ZONE_PX) {
        speed = MAX_SCROLL_SPEED * (1 - (rect.height - yInEl) / EDGE_ZONE_PX);
      }

      scrollSpeedRef.current = speed;
      if (speed !== 0 && rafRef.current == null) {
        rafRef.current = requestAnimationFrame(runAutoScroll);
      }
    },
    [runAutoScroll],
  );

  const handleMouseLeave = useCallback(() => {
    scrollSpeedRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (srcs.length <= 1) return null;

  return (
    <div
      ref={containerRef}
      className="fixed top-[80px] end-[20px] z-[100002] flex flex-col gap-[8px] max-h-[calc(100vh-340px)] overflow-y-auto scrollbar-none p-[8px] rounded-[20px] bg-[var(--solid)] border border-[var(--border)] shadow-md"
      onClick={(e) => e.stopPropagation()}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {srcs.map((src, index) => (
        <button
          key={`${index}-${src}`}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(index)}
          className={`relative shrink-0 w-[52px] h-[52px] rounded-[12px] overflow-hidden outline-none transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
            index === selectedIndex ? "ring-2 ring-[var(--color)]" : "opacity-70 hover:opacity-100"
          }`}
        >
          <img
            src={src}
            alt=""
            draggable={false}
            className="w-full h-full object-cover select-none pointer-events-none"
          />
        </button>
      ))}
    </div>
  );
}
