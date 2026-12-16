import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useRef } from "react";
import type { NormalizedRect } from "./editPipeline";

const MIN_SIZE = 0.08;
const MIN_SQUARE_PX = 60;

type CornerId = "nw" | "ne" | "se" | "sw";
type HandleId = CornerId | "n" | "s" | "e" | "w" | "move";

interface DragState {
  handle: HandleId;
  startClientX: number;
  startClientY: number;
  startRect: NormalizedRect;
}

interface CropOverlayProps {
  width: number;
  height: number;
  value: NormalizedRect;
  onChange: (rect: NormalizedRect) => void;
  square?: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const CORNER_SIGNS: Record<CornerId, [number, number]> = {
  nw: [-1, -1],
  ne: [1, -1],
  se: [1, 1],
  sw: [-1, 1],
};

const ALL_HANDLES: { id: HandleId; cursor: string; className: string }[] = [
  { id: "nw", cursor: "nwse-resize", className: "top-0 left-0 -translate-x-1/2 -translate-y-1/2" },
  { id: "n", cursor: "ns-resize", className: "top-0 left-1/2 -translate-x-1/2 -translate-y-1/2" },
  {
    id: "ne",
    cursor: "nesw-resize",
    className: "top-0 left-full -translate-x-1/2 -translate-y-1/2",
  },
  {
    id: "e",
    cursor: "ew-resize",
    className: "top-1/2 left-full -translate-x-1/2 -translate-y-1/2",
  },
  {
    id: "se",
    cursor: "nwse-resize",
    className: "top-full left-full -translate-x-1/2 -translate-y-1/2",
  },
  {
    id: "s",
    cursor: "ns-resize",
    className: "top-full left-1/2 -translate-x-1/2 -translate-y-1/2",
  },
  {
    id: "sw",
    cursor: "nesw-resize",
    className: "top-full left-0 -translate-x-1/2 -translate-y-1/2",
  },
  { id: "w", cursor: "ew-resize", className: "top-1/2 left-0 -translate-x-1/2 -translate-y-1/2" },
];

const CORNER_HANDLES = ALL_HANDLES.filter((h) => h.id in CORNER_SIGNS);

function resizeSquareCorner(
  corner: CornerId,
  startRect: NormalizedRect,
  dxPx: number,
  dyPx: number,
  boxW: number,
  boxH: number,
): NormalizedRect {
  const [sx, sy] = CORNER_SIGNS[corner];

  const startLeft = startRect.x * boxW;
  const startTop = startRect.y * boxH;
  const startSize = startRect.w * boxW;

  const anchorX = sx === 1 ? startLeft : startLeft + startSize;
  const anchorY = sy === 1 ? startTop : startTop + startSize;

  const growPx = (sx * dxPx + sy * dyPx) / 2;
  let size = Math.max(MIN_SQUARE_PX, startSize + growPx);

  size = sx === 1 ? Math.min(size, boxW - anchorX) : Math.min(size, anchorX);
  size = sy === 1 ? Math.min(size, boxH - anchorY) : Math.min(size, anchorY);
  size = Math.max(1, size);

  const left = sx === 1 ? anchorX : anchorX - size;
  const top = sy === 1 ? anchorY : anchorY - size;

  return { x: left / boxW, y: top / boxH, w: size / boxW, h: size / boxH };
}

export default function CropOverlay({
  width,
  height,
  value,
  onChange,
  square = false,
}: CropOverlayProps) {
  const dragRef = useRef<DragState | null>(null);

  const beginDrag = useCallback(
    (handle: HandleId) => (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startRect: value,
      };
    },
    [value],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || width <= 0 || height <= 0) return;
      e.preventDefault();

      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      const s = drag.startRect;

      if (drag.handle === "move") {
        const dx = dxPx / width;
        const dy = dyPx / height;
        const maxX = 1 - s.w;
        const maxY = 1 - s.h;
        onChange({
          x: Math.min(Math.max(maxX, 0), Math.max(0, s.x + dx)),
          y: Math.min(Math.max(maxY, 0), Math.max(0, s.y + dy)),
          w: s.w,
          h: s.h,
        });
        return;
      }

      if (square) {
        onChange(resizeSquareCorner(drag.handle as CornerId, s, dxPx, dyPx, width, height));
        return;
      }

      const dx = dxPx / width;
      const dy = dyPx / height;
      let left = s.x;
      let top = s.y;
      let right = s.x + s.w;
      let bottom = s.y + s.h;

      if (drag.handle.includes("w")) left = clamp01(Math.min(s.x + dx, right - MIN_SIZE));
      if (drag.handle.includes("e")) right = clamp01(Math.max(s.x + s.w + dx, left + MIN_SIZE));
      if (drag.handle.includes("n")) top = clamp01(Math.min(s.y + dy, bottom - MIN_SIZE));
      if (drag.handle.includes("s")) bottom = clamp01(Math.max(s.y + s.h + dy, top + MIN_SIZE));

      onChange({ x: left, y: top, w: right - left, h: bottom - top });
    },
    [width, height, onChange, square],
  );

  const endDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  }, []);

  const rectStyle = {
    left: `${value.x * 100}%`,
    top: `${value.y * 100}%`,
    width: `${value.w * 100}%`,
    height: `${value.h * 100}%`,
    boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
  };

  const handles = square ? CORNER_HANDLES : ALL_HANDLES;

  return (
    <div className="absolute inset-0 select-none touch-none" style={{ cursor: "default" }}>
      <div
        className="absolute border-2 border-white touch-none"
        style={rectStyle}
        onPointerDown={beginDrag("move")}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="absolute inset-0" style={{ cursor: "move" }}>
          <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/40" />
          <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/40" />
          <div className="absolute top-1/3 left-0 right-0 h-px bg-white/40" />
          <div className="absolute top-2/3 left-0 right-0 h-px bg-white/40" />
        </div>

        {handles.map((h) => (
          <div
            key={h.id}
            onPointerDown={beginDrag(h.id)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`absolute w-[16px] h-[16px] rounded-full bg-white border-2 border-[var(--color)] shadow-md touch-none ${h.className}`}
            style={{ cursor: h.cursor }}
          />
        ))}
      </div>
    </div>
  );
}
