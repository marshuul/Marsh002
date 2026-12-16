export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type EditOp =
  { type: "rotate"; degrees: 90 | 180 | 270 } | { type: "flipH" } | { type: "flipV" };

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  return ctx;
}

function applyOp(src: HTMLCanvasElement, op: EditOp): HTMLCanvasElement {
  const out = document.createElement("canvas");

  if (op.type === "rotate") {
    const swap = op.degrees === 90 || op.degrees === 270;
    out.width = swap ? src.height : src.width;
    out.height = swap ? src.width : src.height;
    const ctx = get2dContext(out);
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((op.degrees * Math.PI) / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return out;
  }

  out.width = src.width;
  out.height = src.height;
  const ctx = get2dContext(out);
  if (op.type === "flipH") {
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(0, out.height);
    ctx.scale(1, -1);
  }
  ctx.drawImage(src, 0, 0);
  return out;
}

export function renderPipeline(
  source: HTMLImageElement,
  ops: readonly EditOp[],
): HTMLCanvasElement {
  let canvas = document.createElement("canvas");
  canvas.width = source.naturalWidth;
  canvas.height = source.naturalHeight;
  get2dContext(canvas).drawImage(source, 0, 0);
  for (const op of ops) canvas = applyOp(canvas, op);
  return canvas;
}

export function cropCanvas(src: HTMLCanvasElement, rect: NormalizedRect): HTMLCanvasElement {
  const x = Math.round(rect.x * src.width);
  const y = Math.round(rect.y * src.height);
  const w = Math.max(1, Math.round(rect.w * src.width));
  const h = Math.max(1, Math.round(rect.h * src.height));
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  get2dContext(out).drawImage(src, x, y, w, h, 0, 0, w, h);
  return out;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/png"): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export image."));
    }, type);
  });
}

export function computeFitSize(
  natural: { w: number; h: number },
  maxBox: { w: number; h: number },
): { w: number; h: number } {
  if (natural.w <= 0 || natural.h <= 0) return { w: maxBox.w, h: maxBox.h };
  const scale = Math.min(maxBox.w / natural.w, maxBox.h / natural.h, 1);
  return {
    w: Math.max(1, Math.round(natural.w * scale)),
    h: Math.max(1, Math.round(natural.h * scale)),
  };
}
