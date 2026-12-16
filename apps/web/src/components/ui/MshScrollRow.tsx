import {
  type PointerEvent,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

interface MshScrollRowProps {
  children: ReactNode;
  /** The side the items sit on, and where the row starts when it has to scroll. */
  align?: "start" | "end";
  className?: string;
}

const DRAG_THRESHOLD = 4;

/**
 * A row that scrolls sideways when its items don't fit. An edge only fades while there is more to
 * see on that side. Besides wheel and touch, the row can be dragged with the mouse.
 */
export default function MshScrollRow({
  children,
  align = "start",
  className = "",
}: MshScrollRowProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });

  // An end-aligned row stays at its right edge until the person scrolls away from it.
  const pinnedToEnd = useRef(align === "end");

  const measure = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const left = element.scrollLeft > 1;
    const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
    setMore((current) =>
      current.left === left && current.right === right ? current : { left, right },
    );
  }, []);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    const content = contentRef.current;
    if (!element || !content) return;
    const onResize = () => {
      if (pinnedToEnd.current) element.scrollLeft = element.scrollWidth;
      measure();
    };
    onResize();
    const observer = new ResizeObserver(onResize);
    observer.observe(element);
    observer.observe(content);
    return () => observer.disconnect();
  }, [measure]);

  const scrollable = more.left || more.right;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current.moved = false;
    if (event.pointerType !== "mouse" || event.button !== 0 || !scrollable) return;
    drag.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startScroll: scrollRef.current?.scrollLeft ?? 0,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const element = scrollRef.current;
    if (!drag.current.active || !element) return;
    const distance = event.clientX - drag.current.startX;
    if (!drag.current.moved && Math.abs(distance) > DRAG_THRESHOLD) {
      // Captured only once it is a real drag, so plain clicks still reach the item.
      drag.current.moved = true;
      element.setPointerCapture(event.pointerId);
    }
    if (drag.current.moved) element.scrollLeft = drag.current.startScroll - distance;
  };
  const onPointerEnd = () => {
    drag.current.active = false;
  };

  return (
    <div
      ref={scrollRef}
      dir="ltr"
      data-more-left={more.left}
      data-more-right={more.right}
      onScroll={({ currentTarget: row }) => {
        pinnedToEnd.current =
          align === "end" && row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
        measure();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        // Letting go after a drag must not also open the item under the pointer.
        if (!drag.current.moved) return;
        drag.current.moved = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      className={`msh-scroll-row max-w-full overflow-x-auto overflow-y-hidden scrollbar-none ${scrollable ? "cursor-grab select-none" : ""} ${className}`}
    >
      {/* Aligning inside a content-sized box keeps the first item reachable when the row overflows. */}
      <div
        ref={contentRef}
        className={`flex w-max min-w-full items-stretch gap-[10px] ${align === "end" ? "justify-end" : "justify-start"}`}
      >
        {children}
      </div>
    </div>
  );
}
