import type { CanvasHTMLAttributes } from "react";
import { memo, useEffect, useRef, useState } from "react";
import { useElementVisibility } from "../../hooks/useElementVisibility";
import { useVisualPerformance } from "../../hooks/useVisualPerformance";
import { cn } from "../../lib/utils";
import { decorativePixelRatio } from "../../lib/visualPerformance";

const DEFAULT_GLYPHS = "01·•+*/\\\\<>= ";
const FALLBACK_COLOR = "#6B7280";

export interface MarshMatrixProps extends CanvasHTMLAttributes<HTMLCanvasElement> {
  glyphs?: string;
  cellSize?: number;
  mutationRate?: number;
  interval?: number;
  fadeBottom?: number;
  color?: string;
  opacity?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function resolveColor(canvas: HTMLCanvasElement, color: string) {
  const probe = document.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const context = probe.getContext("2d", { willReadFrequently: true });
  if (!context) return { r: 107, g: 114, b: 128, a: 1 };

  const colorProbe = document.createElement("span");
  colorProbe.style.color = color;
  colorProbe.style.position = "absolute";
  colorProbe.style.visibility = "hidden";
  canvas.parentElement?.appendChild(colorProbe);

  const resolvedColor = getComputedStyle(colorProbe).color || FALLBACK_COLOR;
  colorProbe.remove();

  context.fillStyle = FALLBACK_COLOR;
  context.fillStyle = resolvedColor;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;

  return { r, g, b, a: a / 255 };
}

/**
 * A full-container animated matrix background. Place it in a relative parent;
 * its absolute base layer keeps all sibling content above the animation.
 */
function MarshMatrix({
  glyphs = DEFAULT_GLYPHS,
  cellSize = 14,
  mutationRate = 0.04,
  interval = 90,
  fadeBottom = 0.6,
  color = "var(--color)",
  opacity = 0.4,
  className,
  style,
  ...props
}: MarshMatrixProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visible = useElementVisibility(canvasRef);
  const { reducedMotion, frameInterval } = useVisualPerformance();
  const [isReady, setIsReady] = useState(false);
  const rgbaRef = useRef({ r: 107, g: 114, b: 128, a: 1 });
  const drawRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visible) return;

    const updateColor = () => {
      const nextColor = resolveColor(canvas, color);
      const currentColor = rgbaRef.current;
      if (
        nextColor.r === currentColor.r &&
        nextColor.g === currentColor.g &&
        nextColor.b === currentColor.b &&
        nextColor.a === currentColor.a
      )
        return;
      rgbaRef.current = nextColor;
      drawRef.current();
    };

    updateColor();

    const themeObserver = new MutationObserver(updateColor);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-color", "data-follow-accent"],
    });

    return () => themeObserver.disconnect();
  }, [color, visible]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!visible) {
      canvas.width = canvas.height = 0;
      setIsReady(false);
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) return;

    const safeGlyphs = glyphs || DEFAULT_GLYPHS;
    const safeCellSize = Math.max(1, cellSize);
    const safeMutationRate = clamp(mutationRate, 0, 1);
    const safeInterval = Math.max(frameInterval, interval);
    const safeFadeBottom = clamp(fadeBottom, 0, 1);
    const font = `${Math.max(1, safeCellSize - 2)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let columns = 0;
    let rows = 0;
    let mutations = 0;
    let cells: string[] = [];
    let alphas = new Float64Array(0);
    let fades = new Float64Array(0);
    let fillStyles: string[] = [];
    let changed = new Uint8Array(0);
    let repaint = new Uint8Array(0);
    let changedIndices = new Uint32Array(0);
    let glyphLeft = 0;
    let glyphRight = 0;
    let glyphTop = 0;
    let glyphBottom = 0;
    let direction: "ltr" | "rtl" = "ltr";
    let animationFrame = 0;
    let startFrame = 0;
    let tickTimeout = 0;
    let lastTick = 0;
    let stopped = false;
    let initialized = false;
    let resolutionQuery: MediaQueryList | null = null;

    const randomGlyph = () => safeGlyphs[Math.floor(Math.random() * safeGlyphs.length)];

    const updateFillStyle = (index: number) => {
      const { r, g, b, a: colorAlpha } = rgbaRef.current;
      const alpha = alphas[index] * fades[Math.floor(index / columns)] * colorAlpha;
      fillStyles[index] = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const measureGlyphs = () => {
      glyphLeft = glyphRight = glyphTop = glyphBottom = 0;
      for (const glyph of new Set(safeGlyphs.split(""))) {
        const metrics = context.measureText(glyph);
        glyphLeft = Math.min(glyphLeft, -metrics.actualBoundingBoxLeft);
        glyphRight = Math.max(glyphRight, metrics.actualBoundingBoxRight);
        glyphTop = Math.min(glyphTop, -metrics.actualBoundingBoxAscent);
        glyphBottom = Math.max(glyphBottom, metrics.actualBoundingBoxDescent);
      }
    };

    const resize = () => {
      const { clientWidth: nextWidth, clientHeight: nextHeight } = canvas;
      const nextPixelRatio = decorativePixelRatio(nextWidth, nextHeight);
      if (
        initialized &&
        width === nextWidth &&
        height === nextHeight &&
        pixelRatio === nextPixelRatio
      )
        return false;

      width = nextWidth;
      height = nextHeight;
      pixelRatio = nextPixelRatio;

      canvas.width = Math.max(1, Math.floor(width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(height * pixelRatio));
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.font = font;
      context.textBaseline = "top";
      direction = getComputedStyle(canvas).direction === "rtl" ? "rtl" : "ltr";
      context.direction = direction;
      measureGlyphs();

      columns = Math.ceil(width / safeCellSize);
      rows = Math.ceil(height / safeCellSize);
      const total = columns * rows;
      mutations = total > 0 ? Math.max(1, Math.floor(total * safeMutationRate)) : 0;
      cells = Array.from({ length: total }, randomGlyph);
      alphas = Float64Array.from({ length: total }, () => 0.05 + Math.random() * 0.35);
      fades = Float64Array.from({ length: rows }, (_, y) =>
        safeFadeBottom > 0 ? 1 - (y / rows) * safeFadeBottom : 1,
      );
      fillStyles = new Array<string>(total);
      changed = new Uint8Array(total);
      repaint = new Uint8Array(total);
      changedIndices = new Uint32Array(mutations);
      for (let index = 0; index < total; index++) updateFillStyle(index);
      return true;
    };

    const drawCell = (index: number) => {
      context.fillStyle = fillStyles[index];
      context.fillText(
        cells[index],
        (index % columns) * safeCellSize,
        Math.floor(index / columns) * safeCellSize,
      );
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      for (let index = 0; index < cells.length; index++) drawCell(index);
    };

    const drawChanges = (count: number) => {
      // Dense updates are cheaper as a full redraw. Sparse updates clip to the
      // changed ink, including overhangs and the neighboring glyphs beneath it.
      if (safeMutationRate >= 0.15) {
        draw();
        return;
      }
      const clip = new Path2D();
      repaint.fill(0);
      for (let offset = 0; offset < count; offset++) {
        const index = changedIndices[offset];
        const x = (index % columns) * safeCellSize;
        const y = Math.floor(index / columns) * safeCellSize;
        // Integer device pixels prevent clipping from changing antialiasing.
        const left = Math.floor((x + glyphLeft) * pixelRatio) - 1;
        const top = Math.floor((y + glyphTop) * pixelRatio) - 1;
        const right = Math.ceil((x + glyphRight) * pixelRatio) + 1;
        const bottom = Math.ceil((y + glyphBottom) * pixelRatio) + 1;
        clip.rect(left, top, right - left, bottom - top);

        const padding = 1 / pixelRatio;
        const firstColumn = Math.max(
          0,
          Math.ceil((left / pixelRatio - glyphRight - padding) / safeCellSize),
        );
        const lastColumn = Math.min(
          columns - 1,
          Math.floor((right / pixelRatio - glyphLeft + padding) / safeCellSize),
        );
        const firstRow = Math.max(
          0,
          Math.ceil((top / pixelRatio - glyphBottom - padding) / safeCellSize),
        );
        const lastRow = Math.min(
          rows - 1,
          Math.floor((bottom / pixelRatio - glyphTop + padding) / safeCellSize),
        );
        for (let row = firstRow; row <= lastRow; row++) {
          repaint.fill(1, row * columns + firstColumn, row * columns + lastColumn + 1);
        }
      }

      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clip(clip);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      // Keep the original paint order for glyphs that overlap adjacent cells.
      for (let index = 0; index < cells.length; index++) {
        if (repaint[index]) drawCell(index);
      }
      context.restore();
    };

    drawRef.current = () => {
      for (let index = 0; index < cells.length; index++) updateFillStyle(index);
      if (initialized) draw();
    };

    const directionObserver = new MutationObserver(() => {
      if (!initialized) return;
      const nextDirection = getComputedStyle(canvas).direction === "rtl" ? "rtl" : "ltr";
      if (nextDirection === direction) return;
      direction = nextDirection;
      context.direction = direction;
      measureGlyphs();
      draw();
    });
    // Ancestors can change direction without changing this component's props.
    for (let ancestor: HTMLElement | null = canvas; ancestor; ancestor = ancestor.parentElement) {
      directionObserver.observe(ancestor, {
        attributes: true,
        attributeFilter:
          ancestor === canvas || ancestor === document.documentElement
            ? ["dir", "class", "style"]
            : ["dir"],
      });
    }

    const canAnimate = () =>
      !stopped && initialized && !reducedMotion && !document.hidden && mutations > 0;

    const scheduleTick = () => {
      if (!canAnimate()) return;
      // Sleep between mutations instead of waking up on every display frame.
      tickTimeout = window.setTimeout(
        () => {
          tickTimeout = 0;
          animationFrame = requestAnimationFrame(tick);
        },
        Math.max(0, Math.ceil(safeInterval - (performance.now() - lastTick))) + 1,
      );
    };

    const tick = () => {
      const time = performance.now();
      animationFrame = 0;
      if (!canAnimate()) return;

      if (decorativePixelRatio(width, height) !== pixelRatio) {
        resize();
        draw();
      }

      if (time - lastTick >= safeInterval) {
        lastTick = time;
        const total = columns * rows;
        let changedCount = 0;
        changed.fill(0);

        for (let index = 0; index < mutations; index++) {
          const cellIndex = Math.floor(Math.random() * total);
          cells[cellIndex] = randomGlyph();
          alphas[cellIndex] = 0.05 + Math.random() * 0.45;
          if (!changed[cellIndex]) {
            changed[cellIndex] = 1;
            changedIndices[changedCount++] = cellIndex;
          }
        }

        for (let offset = 0; offset < changedCount; offset++) {
          updateFillStyle(changedIndices[offset]);
        }
        drawChanges(changedCount);
      }

      scheduleTick();
    };

    const updateActivity = () => {
      window.clearTimeout(tickTimeout);
      cancelAnimationFrame(animationFrame);
      tickTimeout = animationFrame = 0;
      if (canAnimate()) animationFrame = requestAnimationFrame(tick);
    };

    const watchResolution = () => {
      resolutionQuery?.removeEventListener("change", updateResolution);
      resolutionQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      resolutionQuery.addEventListener("change", updateResolution);
    };
    const updateResolution = () => {
      if (initialized && resize()) draw();
      watchResolution();
      updateActivity();
    };
    watchResolution();

    const resizeObserver = new ResizeObserver(() => {
      if (!initialized) return;
      if (resize()) draw();
      updateActivity();
    });
    resizeObserver.observe(canvas);

    startFrame = requestAnimationFrame(() => {
      if (stopped) return;
      resize();
      initialized = true;
      draw();
      setIsReady(true);
      updateActivity();
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(startFrame);
      cancelAnimationFrame(animationFrame);
      window.clearTimeout(tickTimeout);
      resizeObserver.disconnect();
      directionObserver.disconnect();
      resolutionQuery?.removeEventListener("change", updateResolution);
      drawRef.current = () => {};
      canvas.width = canvas.height = 0;
    };
  }, [cellSize, fadeBottom, glyphs, interval, mutationRate, visible, reducedMotion, frameInterval]);

  return (
    <canvas
      ref={canvasRef}
      width={0}
      height={0}
      className={cn(
        "pointer-events-none absolute inset-0 z-0 block h-full w-full transition-opacity duration-500 ease-out",
        className,
      )}
      style={{ opacity: isReady ? clamp(opacity, 0, 1) : 0, ...style }}
      aria-hidden="true"
      {...props}
    />
  );
}

export default memo(MarshMatrix);
