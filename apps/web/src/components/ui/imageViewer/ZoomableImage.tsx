import { animate } from "motion/react";
import {
  type CSSProperties,
  forwardRef,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import {
  clamp,
  clampPan,
  distance,
  midpoint,
  type Point,
  type Size,
  zoomAtPoint,
} from "./zoomMath";

type AnimControls = ReturnType<typeof animate>;
type EaseName = "easeOut" | "easeIn";

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const DOUBLE_TAP_SCALE = 2.5;
const SWIPE_COMMIT_PX = 70;
const TAP_SLOP = 6;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_DIST = 34;
const SWIPE_ELASTIC = 0.62;
const EASE_OUT: EaseName = "easeOut";
const EASE_IN: EaseName = "easeIn";

type GestureMode = "pan" | "pinch" | "swipe";

interface GestureState {
  mode: GestureMode;
  startScale: number;
  startTx: number;
  startTy: number;
  startDist: number;
  startMid: Point;
  lastMid: Point;
  moved: boolean;
}

interface AnimTarget {
  scale?: number;
  tx?: number;
  ty?: number;
  opacity?: number;
}

export interface ZoomableImageHandle {
  goPrev: () => void;
  goNext: () => void;
}

interface ZoomableImageProps {
  src: string;
  fullResolutionSrc?: string;
  name: string;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  active: boolean;
}

const ZoomableImage = forwardRef<ZoomableImageHandle, ZoomableImageProps>(function ZoomableImage(
  { src, fullResolutionSrc, name, hasPrev, hasNext, onPrev, onNext, active },
  ref,
) {
  const imgRef = useRef<HTMLImageElement>(null);

  const scaleRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const opacityRef = useRef(1);
  const draggingRef = useRef(false);

  const baseRef = useRef<Size>({ w: 0, h: 0 });
  const centerRef = useRef<Point>({ x: 0, y: 0 });
  const viewportRef = useRef<Size>({ w: 0, h: 0 });

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const gestureRef = useRef<GestureState | null>(null);
  const animControlsRef = useRef<AnimControls[]>([]);
  const rafRef = useRef<number | null>(null);
  const isNavigatingRef = useRef(false);
  const pendingEnterRef = useRef<{ tx: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const measuredForRef = useRef<string | null>(null);

  const hasPrevRef = useRef(hasPrev);
  const hasNextRef = useRef(hasNext);
  hasPrevRef.current = hasPrev;
  hasNextRef.current = hasNext;
  const onPrevRef = useRef(onPrev);
  const onNextRef = useRef(onNext);
  onPrevRef.current = onPrev;
  onNextRef.current = onNext;

  const applyTransform = () => {
    const img = imgRef.current;
    if (!img) return;
    img.style.transform = `translate3d(${txRef.current}px, ${tyRef.current}px, 0) scale(${scaleRef.current})`;
    img.style.opacity = String(opacityRef.current);
    img.style.cursor = draggingRef.current
      ? "grabbing"
      : scaleRef.current > 1.02
        ? "grab"
        : "zoom-in";
  };

  const scheduleRender = () => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      applyTransform();
    });
  };

  const stopAnimations = () => {
    animControlsRef.current.forEach((c) => c.stop());
    animControlsRef.current = [];
  };

  const animateTransform = (
    target: AnimTarget,
    opts?: { duration?: number; ease?: EaseName; onComplete?: () => void },
  ) => {
    stopAnimations();
    const duration = opts?.duration ?? 0.3;
    const ease = opts?.ease ?? EASE_OUT;
    const controls: AnimControls[] = [];
    let pending = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      opts?.onComplete?.();
    };
    const done = () => {
      pending -= 1;
      if (pending <= 0) finish();
    };
    const track = (from: number, to: number | undefined, apply: (v: number) => void) => {
      if (to === undefined || Math.abs(to - from) < 0.001) return;
      pending += 1;
      controls.push(
        animate(from, to, {
          duration,
          ease,
          onUpdate: (v) => {
            apply(v);
            scheduleRender();
          },
          onComplete: done,
        }),
      );
    };
    track(scaleRef.current, target.scale, (v) => (scaleRef.current = v));
    track(txRef.current, target.tx, (v) => (txRef.current = v));
    track(tyRef.current, target.ty, (v) => (tyRef.current = v));
    track(opacityRef.current, target.opacity, (v) => (opacityRef.current = v));
    animControlsRef.current = controls;
    if (pending === 0) finish();
  };

  const measureBase = () => {
    const img = imgRef.current;
    if (!img) return;
    img.style.transform = "translate3d(0px, 0px, 0) scale(1)";
    img.style.opacity = "1";
    const rect = img.getBoundingClientRect();
    baseRef.current = { w: rect.width, h: rect.height };
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    viewportRef.current = { w: window.innerWidth, h: window.innerHeight };

    const pending = pendingEnterRef.current;
    pendingEnterRef.current = null;
    scaleRef.current = 1;

    if (pending) {
      txRef.current = pending.tx;
      tyRef.current = 0;
      opacityRef.current = 0;
      applyTransform();
      requestAnimationFrame(() => {
        animateTransform(
          { tx: 0, ty: 0, opacity: 1 },
          {
            duration: 0.32,
            onComplete: () => {
              isNavigatingRef.current = false;
            },
          },
        );
      });
    } else {
      txRef.current = 0;
      tyRef.current = 0;
      opacityRef.current = 1;
      applyTransform();
    }
  };

  const maybeMeasure = () => {
    if (measuredForRef.current === src) return;
    measuredForRef.current = src;
    measureBase();
  };

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete) maybeMeasure();
  }, [src]);

  useEffect(() => {
    if (!active) return;
    const onResize = () => {
      stopAnimations();
      measuredForRef.current = null;
      maybeMeasure();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [active]);

  const commitNavigate = (direction: 1 | -1) => {
    if (isNavigatingRef.current) return;
    if (direction > 0 && !hasNextRef.current) {
      animateTransform({ tx: 0, ty: 0 });
      return;
    }
    if (direction < 0 && !hasPrevRef.current) {
      animateTransform({ tx: 0, ty: 0 });
      return;
    }
    isNavigatingRef.current = true;
    const stageW = viewportRef.current.w || window.innerWidth;
    const exitTx = direction > 0 ? -stageW * 0.4 : stageW * 0.4;
    animateTransform(
      { tx: exitTx, ty: 0, opacity: 0, scale: 1 },
      {
        duration: 0.2,
        ease: EASE_IN,
        onComplete: () => {
          pendingEnterRef.current = { tx: -exitTx };
          if (direction > 0) onNextRef.current();
          else onPrevRef.current();
        },
      },
    );
  };

  useImperativeHandle(ref, () => ({
    goPrev: () => commitNavigate(-1),
    goNext: () => commitNavigate(1),
  }));

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !active) return;
    const onWheel = (e: WheelEvent) => {
      if (isNavigatingRef.current) return;
      e.preventDefault();
      stopAnimations();
      const intensity = e.ctrlKey ? 0.018 : 0.0022;
      const rawDelta = clamp(e.deltaY, -140, 140);
      const factor = Math.exp(-rawDelta * intensity);
      const nextScale = clamp(scaleRef.current * factor, MIN_SCALE, MAX_SCALE);
      if (Math.abs(nextScale - scaleRef.current) < 0.0001) return;
      const z = zoomAtPoint(
        { scale: scaleRef.current, tx: txRef.current, ty: tyRef.current },
        centerRef.current,
        { x: e.clientX, y: e.clientY },
        nextScale,
      );
      const p = clampPan(z.tx, z.ty, nextScale, baseRef.current, viewportRef.current);
      scaleRef.current = nextScale;
      txRef.current = p.x;
      tyRef.current = p.y;
      scheduleRender();
    };
    img.addEventListener("wheel", onWheel, { passive: false });
    return () => img.removeEventListener("wheel", onWheel);
  }, [active]);

  const handleTapRelease = (clientX: number, clientY: number) => {
    const now = performance.now();
    const last = lastTapRef.current;
    if (
      last &&
      now - last.time < DOUBLE_TAP_MS &&
      distance({ x: clientX, y: clientY }, last) < DOUBLE_TAP_DIST
    ) {
      lastTapRef.current = null;
      const targetScale = scaleRef.current > 1.02 ? 1 : DOUBLE_TAP_SCALE;
      if (targetScale === 1) {
        animateTransform({ scale: 1, tx: 0, ty: 0 });
      } else {
        const z = zoomAtPoint(
          { scale: scaleRef.current, tx: txRef.current, ty: tyRef.current },
          centerRef.current,
          { x: clientX, y: clientY },
          targetScale,
        );
        const p = clampPan(z.tx, z.ty, targetScale, baseRef.current, viewportRef.current);
        animateTransform({ scale: targetScale, tx: p.x, ty: p.y });
      }
    } else {
      lastTapRef.current = { time: now, x: clientX, y: clientY };
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (isNavigatingRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const img = imgRef.current;
    if (!img) return;
    img.setPointerCapture(e.pointerId);
    stopAnimations();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointersRef.current.values());

    if (pts.length === 2) {
      const [a, b] = pts;
      draggingRef.current = true;
      gestureRef.current = {
        mode: "pinch",
        startScale: scaleRef.current,
        startTx: txRef.current,
        startTy: tyRef.current,
        startDist: Math.max(distance(a, b), 1),
        startMid: midpoint(a, b),
        lastMid: midpoint(a, b),
        moved: false,
      };
    } else if (pts.length === 1) {
      const mode: GestureMode = scaleRef.current > 1.02 ? "pan" : "swipe";
      draggingRef.current = mode === "pan";
      gestureRef.current = {
        mode,
        startScale: scaleRef.current,
        startTx: txRef.current,
        startTy: tyRef.current,
        startDist: 0,
        startMid: pts[0],
        lastMid: pts[0],
        moved: false,
      };
    }
    applyTransform();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;
    const pts = Array.from(pointersRef.current.values());

    if (g.mode === "pinch" && pts.length >= 2) {
      const [a, b] = pts;
      const newDist = Math.max(distance(a, b), 1);
      const newMid = midpoint(a, b);
      const rawScale = g.startScale * (newDist / g.startDist);
      const nextScale = clamp(rawScale, MIN_SCALE, MAX_SCALE);
      const z = zoomAtPoint(
        { scale: scaleRef.current, tx: txRef.current, ty: tyRef.current },
        centerRef.current,
        g.lastMid,
        nextScale,
      );
      const tx = z.tx + (newMid.x - g.lastMid.x);
      const ty = z.ty + (newMid.y - g.lastMid.y);
      const p = clampPan(tx, ty, nextScale, baseRef.current, viewportRef.current);
      scaleRef.current = nextScale;
      txRef.current = p.x;
      tyRef.current = p.y;
      g.lastMid = newMid;
      g.moved = true;
      scheduleRender();
      return;
    }

    if (g.mode === "pan" && pts.length === 1) {
      const dx = pts[0].x - g.startMid.x;
      const dy = pts[0].y - g.startMid.y;
      if (Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
      const p = clampPan(
        g.startTx + dx,
        g.startTy + dy,
        scaleRef.current,
        baseRef.current,
        viewportRef.current,
      );
      txRef.current = p.x;
      tyRef.current = p.y;
      scheduleRender();
      return;
    }

    if (g.mode === "swipe" && pts.length === 1) {
      const dx = pts[0].x - g.startMid.x;
      const dy = pts[0].y - g.startMid.y;
      if (Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
      txRef.current = dx * SWIPE_ELASTIC;
      tyRef.current = dy * 0.18;
      scheduleRender();
    }
  };

  const endGesture = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;
    const remaining = pointersRef.current.size;

    if (remaining > 0) {
      const [pt] = Array.from(pointersRef.current.values());
      gestureRef.current = {
        mode: scaleRef.current > 1.02 ? "pan" : "swipe",
        startScale: scaleRef.current,
        startTx: txRef.current,
        startTy: tyRef.current,
        startDist: 0,
        startMid: pt,
        lastMid: pt,
        moved: true,
      };
      return;
    }

    draggingRef.current = false;
    applyTransform();

    if (!g) return;

    if (!g.moved) {
      handleTapRelease(e.clientX, e.clientY);
      gestureRef.current = null;
      return;
    }

    if (g.mode === "swipe") {
      const dx = txRef.current;
      if (dx <= -SWIPE_COMMIT_PX && hasNextRef.current) {
        commitNavigate(1);
      } else if (dx >= SWIPE_COMMIT_PX && hasPrevRef.current) {
        commitNavigate(-1);
      } else {
        animateTransform({ tx: 0, ty: 0 });
      }
    } else if (scaleRef.current <= 1.02) {
      animateTransform({ scale: 1, tx: 0, ty: 0 });
    }

    gestureRef.current = null;
  };

  return (
    <img
      ref={imgRef}
      src={fullResolutionSrc ?? src}
      alt={name}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onLoad={maybeMeasure}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      className="max-w-[90vw] max-h-[calc(100vh-140px)] w-auto h-auto object-contain rounded-[30px] shadow-[0_25px_70px_-20px_rgba(0,0,0,0.55)] select-none pointer-events-auto touch-none cursor-zoom-in"
      style={
        {
          WebkitUserDrag: "none",
          willChange: "transform",
        } as CSSProperties
      }
    />
  );
});

export default ZoomableImage;
