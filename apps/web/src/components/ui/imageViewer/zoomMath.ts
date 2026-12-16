export interface Transform {
  scale: number;
  tx: number;
  ty: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function zoomAtPoint(
  current: Transform,
  center: Point,
  pivot: Point,
  nextScale: number,
): Transform {
  const dx = pivot.x - center.x - current.tx;
  const dy = pivot.y - center.y - current.ty;
  const ratio = 1 - nextScale / current.scale;
  return {
    scale: nextScale,
    tx: current.tx + dx * ratio,
    ty: current.ty + dy * ratio,
  };
}

export function clampPan(tx: number, ty: number, scale: number, base: Size, viewport: Size): Point {
  const scaledW = base.w * scale;
  const scaledH = base.h * scale;
  const maxX = Math.max(0, (scaledW - viewport.w) / 2);
  const maxY = Math.max(0, (scaledH - viewport.h) / 2);
  return { x: clamp(tx, -maxX, maxX), y: clamp(ty, -maxY, maxY) };
}
