import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useElementVisibility } from "../../../../hooks/useElementVisibility";
import { useVisualPerformance } from "../../../../hooks/useVisualPerformance";
import { decorativePixelRatio } from "../../../../lib/visualPerformance";

interface AgentBlurProps {
  active?: boolean;
  sinkBottom?: boolean;
  visible?: boolean;
  grayscale?: boolean;
  fadeIn?: boolean;
}

interface Blob {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  color: Rgb;
  opacity: number;
  phase: number;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const PINK_TINT: Rgb = { r: 244, g: 114, b: 182 };
const BLUE_TINT: Rgb = { r: 56, g: 189, b: 248 };
const GREEN_TINT: Rgb = { r: 52, g: 211, b: 153 };

function parseColor(value: string): Rgb | null {
  const hex = value.trim().match(/^#([\da-f]{3,8})$/i)?.[1];
  if (hex) {
    const normalized =
      hex.length === 3 || hex.length === 4
        ? hex
            .slice(0, 3)
            .split("")
            .map((part) => part + part)
            .join("")
        : hex.slice(0, 6);
    return {
      r: Number.parseInt(normalized.slice(0, 2), 16),
      g: Number.parseInt(normalized.slice(2, 4), 16),
      b: Number.parseInt(normalized.slice(4, 6), 16),
    };
  }

  const channels = value.match(/rgba?\(\s*([\d.]+)[,\s]+\s*([\d.]+)[,\s]+\s*([\d.]+)/i);
  return channels
    ? { r: Number(channels[1]), g: Number(channels[2]), b: Number(channels[3]) }
    : null;
}

function mixColors(first: Rgb, second: Rgb, amount: number): Rgb {
  return {
    r: Math.round(first.r + (second.r - first.r) * amount),
    g: Math.round(first.g + (second.g - first.g) * amount),
    b: Math.round(first.b + (second.b - first.b) * amount),
  };
}

function colorWithAlpha(color: Rgb, alpha: number): string {
  return `rgba(${color.r},${color.g},${color.b},${alpha.toFixed(2)})`;
}

function createBlobColors(accent: Rgb, transparency: Rgb): Rgb[] {
  return [
    transparency,
    accent,
    mixColors(accent, PINK_TINT, 0.62),
    mixColors(accent, BLUE_TINT, 0.64),
    mixColors(accent, GREEN_TINT, 0.62),
  ];
}

let cachedGrainUrl: string | undefined;
function getGrainUrl(): string {
  if (cachedGrainUrl) return cachedGrainUrl;
  const S = 200;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const x = c.getContext("2d")!;
  const id = x.createImageData(S, S);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 28;
  }
  x.putImageData(id, 0, 0);
  cachedGrainUrl = c.toDataURL("image/png");
  return cachedGrainUrl;
}

export default function AgentBlur({
  active,
  sinkBottom,
  visible = true,
  grayscale = false,
  fadeIn = false,
}: AgentBlurProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inView = useElementVisibility(canvasRef, visible);
  const { frameInterval, reducedMotion } = useVisualPerformance();
  const [grainUrl, setGrainUrl] = useState("");
  const [isReady, setIsReady] = useState(!fadeIn);
  const blobsRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const activeRef = useRef(active);

  // Match server markup until hydration has completed.
  useEffect(() => {
    if (inView) setGrainUrl(getGrainUrl());
  }, [inView]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!inView) {
      canvas.width = canvas.height = 0;
      blobsRef.current = [];
      setIsReady(!fadeIn);
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let pixelRatio = 0;
    const sync = () => {
      const nextWidth = canvas.offsetWidth;
      const nextHeight = canvas.offsetHeight;
      const nextRatio = decorativePixelRatio(nextWidth, nextHeight);
      if (width === nextWidth && height === nextHeight && pixelRatio === nextRatio) return;
      width = nextWidth;
      height = nextHeight;
      pixelRatio = nextRatio;
      canvas.width = Math.max(1, Math.floor(width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(height * pixelRatio));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };
    sync();

    const styles = getComputedStyle(canvas);
    const accent = parseColor(styles.getPropertyValue("--color")) ?? {
      r: 37,
      g: 99,
      b: 235,
    };
    const transparency = parseColor(styles.getPropertyValue("--transparency")) ?? accent;
    const colors = createBlobColors(accent, transparency);

    blobsRef.current = [
      {
        x: width * 0.25,
        y: height * 0.45,
        r: 190,
        vx: 0.32,
        vy: 0.22,
        color: colors[0],
        opacity: 0.48,
        phase: 0.0,
      },
      {
        x: width * 0.72,
        y: height * 0.38,
        r: 170,
        vx: -0.26,
        vy: 0.38,
        color: colors[2],
        opacity: 0.88,
        phase: 2.1,
      },
      {
        x: width * 0.5,
        y: height * 0.62,
        r: 210,
        vx: 0.38,
        vy: -0.28,
        color: colors[1],
        opacity: 0.72,
        phase: 4.2,
      },
      {
        x: width * 0.2,
        y: height * 0.74,
        r: 165,
        vx: 0.24,
        vy: -0.32,
        color: colors[3],
        opacity: 0.82,
        phase: 5.4,
      },
      {
        x: width * 0.78,
        y: height * 0.7,
        r: 180,
        vx: -0.34,
        vy: -0.18,
        color: colors[4],
        opacity: 0.84,
        phase: 6.5,
      },
    ];

    let lastPaletteKey = `${styles.getPropertyValue("--color")}|${styles.getPropertyValue("--transparency")}`;
    const updateBlobColors = () => {
      const nextStyles = getComputedStyle(canvas);
      const nextAccent = nextStyles.getPropertyValue("--color");
      const nextTransparency = nextStyles.getPropertyValue("--transparency");
      const nextPaletteKey = `${nextAccent}|${nextTransparency}`;
      if (nextPaletteKey === lastPaletteKey) return;

      const nextColor = parseColor(nextAccent);
      if (!nextColor) return;

      const nextColors = createBlobColors(nextColor, parseColor(nextTransparency) ?? nextColor);
      blobsRef.current.forEach((blob, index) => {
        blob.color = nextColors[index];
      });
      lastPaletteKey = nextPaletteKey;
    };

    let t = 0;
    let frame = 0;
    let timer = 0;
    let lastTime = performance.now();
    let revealStartFrame = 0;
    let revealFrame = 0;

    const draw = (now: number) => {
      if (document.hidden || !canvas.isConnected) return;
      const delta = Math.min(6, Math.max(0, (now - lastTime) / (1000 / 60)));
      lastTime = now;
      t += 0.007 * delta;
      frame += 1;
      if (frame % 30 === 0) updateBlobColors();
      const isStreaming = activeRef.current;
      const speed = isStreaming ? 1.8 : 1;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "screen";

      for (const b of blobsRef.current) {
        b.vx += Math.sin(t * 0.9 + b.phase) * 0.01;
        b.vy += Math.cos(t * 0.8 + b.phase * 1.3) * 0.01;

        b.vx *= 0.987;
        b.vy *= 0.987;

        b.x += b.vx * speed * delta;
        b.y += b.vy * speed * delta;

        const pad = b.r * 0.4;
        if (b.x - pad < 0) b.vx = Math.abs(b.vx);
        if (b.x + pad > width) b.vx = -Math.abs(b.vx);
        if (b.y - pad < 0) b.vy = Math.abs(b.vy);
        if (b.y + pad > height) b.vy = -Math.abs(b.vy);

        const pulse = isStreaming ? 1 + Math.sin(t * 2.4 + b.phase) * 0.14 : 1;
        const radius = b.r * pulse;
        const alpha = (isStreaming ? 0.86 + Math.sin(t * 1.6 + b.phase) * 0.1 : 0.8) * b.opacity;

        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, radius);
        g.addColorStop(0, colorWithAlpha(b.color, alpha));
        g.addColorStop(0.55, colorWithAlpha(b.color, alpha * 0.45));
        g.addColorStop(1, colorWithAlpha(b.color, 0));

        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
      if (!reducedMotion) {
        timer = window.setTimeout(
          () => {
            timer = 0;
            rafRef.current = requestAnimationFrame(draw);
          },
          Math.max(0, frameInterval - (performance.now() - now)),
        );
      }
    };
    draw(lastTime);
    revealStartFrame = requestAnimationFrame(() => {
      revealFrame = requestAnimationFrame(() => setIsReady(true));
    });

    const resizeObserver = new ResizeObserver(sync);
    resizeObserver.observe(canvas);

    return () => {
      cancelAnimationFrame(rafRef.current);
      cancelAnimationFrame(revealStartFrame);
      cancelAnimationFrame(revealFrame);
      window.clearTimeout(timer);
      resizeObserver.disconnect();
      canvas.width = canvas.height = 0;
      blobsRef.current = [];
    };
  }, [inView, frameInterval, reducedMotion, fadeIn]);

  if (!visible) return null;

  const vPos: React.CSSProperties = sinkBottom
    ? { top: "-10px", bottom: "-40px" }
    : { top: 0, bottom: 0 };
  const renderedOpacity = visible && isReady ? 1 : 0;

  return (
    <div
      className="contents"
      style={{
        opacity: renderedOpacity,
        transition: "opacity 300ms ease",
        pointerEvents: "none",
      }}
    >
      <canvas
        ref={canvasRef}
        width={0}
        height={0}
        className="absolute z-[7] h-[150px] pointer-events-none"
        style={{
          ...vPos,
          left: "-60px",
          width: "calc(100% + 120px)",
          filter: grayscale ? "blur(55px) saturate(0)" : "blur(55px) saturate(1)",
          willChange: "transform",
          opacity: renderedOpacity,
          transition: "filter 600ms ease, opacity 300ms ease",
        }}
      />
      {inView && grainUrl && (
        <div
          className="absolute z-[7] pointer-events-none"
          style={{
            ...vPos,
            left: "-60px",
            width: "calc(100% + 120px)",
            backgroundImage: `url(${grainUrl})`,
            backgroundRepeat: "repeat",
            backgroundSize: "200px 200px",
            mixBlendMode: "overlay",
            opacity: renderedOpacity ? 0.065 : 0,
            transition: "opacity 300ms ease",
          }}
        />
      )}
    </div>
  );
}
