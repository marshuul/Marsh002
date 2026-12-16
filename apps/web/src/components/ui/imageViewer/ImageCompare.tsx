import { type PointerEvent as ReactPointerEvent, useCallback, useState } from "react";
import { ExpandIcon, MoreVerticalIcon } from "../../../assets/icons";

interface ImageCompareProps {
  originalSrc: string;
  compressedSrc: string;
  originalLabel: string;
  compressedLabel: string;
  name: string;
}

export default function ImageCompare({
  originalSrc,
  compressedSrc,
  originalLabel,
  compressedLabel,
  name,
}: ImageCompareProps) {
  const [position, setPosition] = useState(50);

  const updatePosition = useCallback((clientX: number, target: HTMLElement) => {
    const bounds = target.getBoundingClientRect();
    const next = ((clientX - bounds.left) / bounds.width) * 100;
    setPosition(Math.max(0, Math.min(100, next)));
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      updatePosition(event.clientX, event.currentTarget);
    },
    [updatePosition],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        updatePosition(event.clientX, event.currentTarget);
      }
    },
    [updatePosition],
  );

  return (
    <div
      className="relative max-h-[calc(100vh-140px)] max-w-[90vw] select-none overflow-hidden rounded-[30px] shadow-[0_25px_70px_-20px_rgba(0,0,0,0.55)] touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
    >
      <img
        src={compressedSrc}
        alt={`${name}, ${compressedLabel}`}
        className="block max-h-[calc(100vh-140px)] max-w-[90vw] object-contain"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img src={originalSrc} alt="" className="h-full w-full object-contain" />
      </div>
      <div
        className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#cbcbcb] shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
        style={{ left: `${position}%` }}
      >
        <span className="absolute left-1/2 top-1/2 flex flex-col gap-y-[3px] h-[40px] w-[16px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[6px] bg-[#cbcbcb] shadow-[0_0_0_1px_rgba(0,0,0,0.25)]">
          <div className="w-[3px] h-[3px] bg-[#818181] rounded-full"></div>
          <div className="w-[3px] h-[3px] bg-[#818181] rounded-full"></div>
          <div className="w-[3px] h-[3px] bg-[#818181] rounded-full"></div>
        </span>
      </div>
      <span
        style={{ fontFamily: "var(--jet-font)" }}
        className="pointer-events-none absolute left-3 bottom-3 rounded-[8px] bg-[color-mix(in_srgb,#000_72%,transparent)] px-2 py-1 text-[11px] font-[600] text-[#fff] uppercase"
      >
        {originalLabel}
      </span>
      <span
        style={{ fontFamily: "var(--jet-font)" }}
        className="pointer-events-none absolute bottom-3 right-3 rounded-[8px] bg-[color-mix(in_srgb,#000_72%,transparent)] px-2 py-1 text-[11px] font-[600] text-[#fff] uppercase"
      >
        {compressedLabel}
      </span>
    </div>
  );
}
