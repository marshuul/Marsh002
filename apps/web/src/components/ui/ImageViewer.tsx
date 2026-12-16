import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowIcon, CloseIcon } from "../../assets/icons";
import { useTranslation } from "../../lib/i18n";
import CropOverlay from "./imageViewer/CropOverlay";
import EditToolbar from "./imageViewer/EditToolbar";
import {
  canvasToBlob,
  computeFitSize,
  cropCanvas,
  type EditOp,
  type NormalizedRect,
  renderPipeline,
} from "./imageViewer/editPipeline";
import ImageCompare from "./imageViewer/ImageCompare";
import ThumbnailStrip from "./imageViewer/ThumbnailStrip";
import ZoomableImage, { type ZoomableImageHandle } from "./imageViewer/ZoomableImage";
import MshTooltip from "./MshTooltip";

export interface ImageViewerImage {
  src: string;
  name: string;
  loadFullResolution?: (signal: AbortSignal) => Promise<string>;
}

export type ImageViewerMode = "view" | "edit";

export interface ImageViewerPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageViewerEditOptions {
  initialMode?: ImageViewerMode;
  square?: boolean;
  initialPosition?: ImageViewerPosition | null;
  onSave?: (result: {
    index: number;
    editedBlob: Blob | null;
    position: ImageViewerPosition | null;
  }) => Promise<boolean>;
  onCloseSession?: () => void;
}

export interface ImageViewerCompareOptions {
  originalSrc: string;
  compressedSrc: string;
  originalLabel?: string;
  compressedLabel?: string;
}

interface ImageViewerProps {
  isOpen: boolean;
  onClose: () => void;
  images: ImageViewerImage[];
  startIndex: number;
  sourceEl: HTMLElement;
  edit?: ImageViewerEditOptions;
  compare?: ImageViewerCompareOptions;
}

const EMPTY_OPS: EditOp[] = [];
const DEFAULT_CROP_RECT: NormalizedRect = { x: 0, y: 0, w: 1, h: 1 };

function cropRectToPosition(rect: NormalizedRect): ImageViewerPosition {
  const rangeX = 1 - rect.w;
  const rangeY = 1 - rect.h;
  return {
    x: rangeX > 0.001 ? (rect.x / rangeX) * 100 : 50,
    y: rangeY > 0.001 ? (rect.y / rangeY) * 100 : 50,
    w: rect.w,
    h: rect.h,
  };
}

function positionToCropRect(pos: ImageViewerPosition): NormalizedRect {
  const w = typeof pos.w === "number" && pos.w > 0 && pos.w <= 1 ? pos.w : 1;
  const h = typeof pos.h === "number" && pos.h > 0 && pos.h <= 1 ? pos.h : 1;
  const x = typeof pos.x === "number" && isFinite(pos.x) ? pos.x : 50;
  const y = typeof pos.y === "number" && isFinite(pos.y) ? pos.y : 50;
  const rangeX = 1 - w;
  const rangeY = 1 - h;
  return {
    x: rangeX > 0.001 ? (x / 100) * rangeX : 0,
    y: rangeY > 0.001 ? (y / 100) * rangeY : 0,
    w,
    h,
  };
}

function isRealSquarePosition(
  pos: ImageViewerPosition | null | undefined,
): pos is ImageViewerPosition {
  if (!pos) return false;
  // w===1 and h===1 together mean "whole image, no square crop ever applied" (impossible
  // for a genuine square crop of a non-square photo, which always pins at most one axis to 1).
  return pos.w > 0 && pos.h > 0 && !(pos.w >= 0.999 && pos.h >= 0.999);
}

function centeredCropRect(workingSize: { w: number; h: number }): NormalizedRect {
  const size = Math.min(workingSize.w, workingSize.h);
  const left = (workingSize.w - size) / 2;
  const top = (workingSize.h - size) / 2;
  return {
    x: left / workingSize.w,
    y: top / workingSize.h,
    w: size / workingSize.w,
    h: size / workingSize.h,
  };
}

export default function ImageViewer({
  isOpen,
  onClose,
  images,
  startIndex,
  sourceEl,
  edit,
  compare,
}: ImageViewerProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(startIndex);
  const zoomableRef = useRef<ZoomableImageHandle>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sourceImgRef = useRef<HTMLImageElement>(null);
  const workingCanvasRef = useRef<HTMLCanvasElement>(null);
  const sizedForRef = useRef<string | null>(null);
  const cropSnapshotRef = useRef<NormalizedRect | null>(null);

  const editable = !!edit;
  const [mode, setMode] = useState<ImageViewerMode>(edit?.initialMode ?? "view");

  const [opsByIndex, setOpsByIndex] = useState<Record<number, EditOp[]>>({});
  const [redoByIndex, setRedoByIndex] = useState<Record<number, EditOp[]>>({});
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<NormalizedRect>(DEFAULT_CROP_RECT);

  const [sourceLoaded, setSourceLoaded] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const [workingSize, setWorkingSize] = useState({ w: 0, h: 0 });
  const [editedPreviewSrc, setEditedPreviewSrc] = useState<string | null>(null);
  const [cropPreviewSrc, setCropPreviewSrc] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });
  const [saving, setSaving] = useState(false);

  const total = images.length;
  const current = images[index] ?? images[0];
  const [enhancedImage, setEnhancedImage] = useState<{
    image: ImageViewerImage;
    src: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  useEffect(() => {
    const loadFullResolution = current.loadFullResolution;
    if (!isOpen || !loadFullResolution || editable || compare) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const src = await loadFullResolution(controller.signal);
        if (controller.signal.aborted) return;
        const decoded = new Image();
        decoded.src = src;
        await decoded.decode();
        if (!controller.signal.aborted) setEnhancedImage({ image: current, src });
      } catch (error: unknown) {
        // Keep the immediate preview usable when sharpening is interrupted.
        if (!controller.signal.aborted) console.warn("Unable to sharpen image preview", error);
      }
    })();
    return () => controller.abort();
  }, [isOpen, current, editable, compare]);
  const hasPrev = index > 0;
  const hasNext = index < total - 1;

  const currentOps = opsByIndex[index] ?? EMPTY_OPS;
  const currentRedo = redoByIndex[index] ?? EMPTY_OPS;

  const sourceReady = sourceLoaded === current.src;

  useEffect(() => {
    sourceEl.style.transition = "opacity 180ms ease";
    sourceEl.style.opacity = isOpen ? "0" : "1";
    return () => {
      sourceEl.style.opacity = "1";
      sourceEl.style.transition = "";
    };
  }, [isOpen, sourceEl]);

  useEffect(() => {
    setSourceError(false);
  }, [current.src]);

  useEffect(() => {
    if (!editable || !sourceReady || !sourceImgRef.current) return;
    const result = renderPipeline(sourceImgRef.current, currentOps);
    const newWorkingSize = { w: result.width, h: result.height };
    setWorkingSize(newWorkingSize);
    setEditedPreviewSrc(currentOps.length > 0 ? result.toDataURL("image/png") : null);

    const visible = workingCanvasRef.current;
    if (visible) {
      visible.width = result.width;
      visible.height = result.height;
      visible.getContext("2d")?.drawImage(result, 0, 0);
    }

    // Seed/center the crop rect the moment a fresh working size is available for this
    // image+ops combination, in the same pass that computes it. Doing this here (rather
    // than in a follow-up effect reacting to workingSize) guarantees the crop preview and
    // overlay never render against the stale full-image DEFAULT_CROP_RECT.
    let rect = cropRect;
    const sizeKey = `${current.src}:${currentOps.length}`;
    if (sizedForRef.current !== sizeKey) {
      sizedForRef.current = sizeKey;
      rect =
        index === 0 && currentOps.length === 0 && isRealSquarePosition(edit?.initialPosition)
          ? positionToCropRect(edit.initialPosition)
          : centeredCropRect(newWorkingSize);
      setCropRect(rect);
    }

    const previewCanvas = edit?.square ? cropCanvas(result, rect) : result;
    setCropPreviewSrc(previewCanvas.toDataURL("image/png"));
  }, [
    editable,
    sourceReady,
    currentOps,
    cropMode,
    cropRect,
    edit?.square,
    edit?.initialPosition,
    index,
    current.src,
  ]);

  useEffect(() => {
    if (!editable) return;
    const onResize = () => setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [editable]);

  const maxBox = useMemo(
    () => ({
      w: Math.min(viewportSize.w * 0.68, 880),
      h: Math.min(viewportSize.h * 0.6, 620),
    }),
    [viewportSize],
  );

  const displaySize = useMemo(() => computeFitSize(workingSize, maxBox), [workingSize, maxBox]);

  const requestClose = useCallback(() => {
    edit?.onCloseSession?.();
    onClose();
  }, [edit, onClose]);

  const switchToView = useCallback(() => {
    setCropMode(false);
    setMode("view");
  }, []);

  const switchToEdit = useCallback(() => setMode("edit"), []);

  const commitPrev = useCallback(() => {
    if (cropMode || !hasPrev) return;
    zoomableRef.current?.goPrev();
  }, [cropMode, hasPrev]);

  const commitNext = useCallback(() => {
    if (cropMode || !hasNext) return;
    zoomableRef.current?.goNext();
  }, [cropMode, hasNext]);

  const pushOp = useCallback(
    (op: EditOp) => {
      setOpsByIndex((prev) => ({
        ...prev,
        [index]: [...(prev[index] ?? []), op],
      }));
      setRedoByIndex((prev) => ({ ...prev, [index]: [] }));
    },
    [index],
  );

  const handleUndo = useCallback(() => {
    if (currentOps.length === 0) return;
    const last = currentOps[currentOps.length - 1];
    setOpsByIndex((prev) => ({ ...prev, [index]: currentOps.slice(0, -1) }));
    setRedoByIndex((prev) => ({ ...prev, [index]: [...currentRedo, last] }));
  }, [currentOps, currentRedo, index]);

  const handleRedo = useCallback(() => {
    if (currentRedo.length === 0) return;
    const last = currentRedo[currentRedo.length - 1];
    setRedoByIndex((prev) => ({ ...prev, [index]: currentRedo.slice(0, -1) }));
    setOpsByIndex((prev) => ({ ...prev, [index]: [...currentOps, last] }));
  }, [currentOps, currentRedo, index]);

  const handleCropStart = useCallback(() => {
    cropSnapshotRef.current = cropRect;
    setCropMode(true);
  }, [cropRect]);

  const handleCropConfirm = useCallback(() => {
    cropSnapshotRef.current = null;
    setCropMode(false);
  }, []);

  const handleCropCancel = useCallback(() => {
    if (cropSnapshotRef.current) setCropRect(cropSnapshotRef.current);
    cropSnapshotRef.current = null;
    setCropMode(false);
  }, []);

  const handleSelectThumbnail = useCallback(
    (i: number) => {
      if (cropMode) return;
      setIndex(i);
    },
    [cropMode],
  );

  const handleSave = useCallback(async () => {
    if (!edit?.onSave || cropMode || saving) return;
    setSaving(true);
    try {
      let editedBlob: Blob | null = null;
      if (currentOps.length > 0 && sourceImgRef.current) {
        const result = renderPipeline(sourceImgRef.current, currentOps);
        editedBlob = await canvasToBlob(result, "image/png");
      }
      const position = edit.square ? cropRectToPosition(cropRect) : null;
      const ok = await edit.onSave({ index, editedBlob, position });
      if (ok) requestClose();
    } finally {
      setSaving(false);
    }
  }, [edit, cropMode, saving, currentOps, cropRect, index, requestClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (cropMode) handleCropCancel();
        else requestClose();
      } else if (e.key === "ArrowLeft") {
        commitPrev();
      } else if (e.key === "ArrowRight") {
        commitNext();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, cropMode, handleCropCancel, requestClose, commitPrev, commitNext]);

  if (typeof document === "undefined") return null;

  const iconButtonCls =
    "shrink-0 flex items-center justify-center outline-none transition-colors duration-150 disabled:opacity-30 disabled:pointer-events-none";
  const toolbarDisabled = cropMode || !sourceReady;
  const zoomableSrc = mode === "view" ? (editedPreviewSrc ?? current.src) : cropPreviewSrc;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="iv"
          role="dialog"
          aria-modal="true"
          aria-label={current.name}
          className={`fixed inset-0 z-[100000] flex flex-col items-center justify-center gap-[14px] bg-[color-mix(in_srgb,var(--overlay-solid)_90%,transparent)] ${
            cropMode ? "cursor-default" : "cursor-pointer"
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          onClick={cropMode ? undefined : requestClose}
        >
          <div
            className="relative flex items-center justify-center cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            {editable && (
              <img
                ref={sourceImgRef}
                src={current.src}
                alt=""
                className="hidden"
                onLoad={() => setSourceLoaded(current.src)}
                onError={() => setSourceError(true)}
              />
            )}

            {compare ? (
              <ImageCompare
                originalSrc={compare.originalSrc}
                compressedSrc={compare.compressedSrc}
                originalLabel={compare.originalLabel ?? "Original"}
                compressedLabel={compare.compressedLabel ?? "Compressed"}
                name={current.name}
              />
            ) : cropMode ? (
              <>
                {!sourceReady && !sourceError && (
                  <p className="text-[14px] font-[500] text-[var(--white)]">
                    {t("dashboard.photoEditorLoading")}
                  </p>
                )}
                {sourceError && (
                  <p className="text-[14px] font-[500] text-[var(--white)]">
                    {t("dashboard.photoEditorError")}
                  </p>
                )}
                {sourceReady && (
                  <div className="relative" style={{ width: displaySize.w, height: displaySize.h }}>
                    <canvas
                      ref={workingCanvasRef}
                      style={{ width: displaySize.w, height: displaySize.h }}
                      className="rounded-[20px] shadow-[0_25px_70px_-20px_rgba(0,0,0,0.55)] block"
                    />
                    <CropOverlay
                      width={displaySize.w}
                      height={displaySize.h}
                      value={cropRect}
                      onChange={setCropRect}
                      square={!!edit?.square}
                    />
                  </div>
                )}
              </>
            ) : mode === "view" || cropPreviewSrc ? (
              <ZoomableImage
                ref={zoomableRef}
                src={zoomableSrc as string}
                fullResolutionSrc={
                  !editable && enhancedImage?.image === current ? enhancedImage.src : undefined
                }
                name={current.name}
                hasPrev={hasPrev}
                hasNext={hasNext}
                onPrev={() => setIndex((i) => Math.max(0, i - 1))}
                onNext={() => setIndex((i) => Math.min(total - 1, i + 1))}
                active={isOpen}
              />
            ) : (
              <>
                {!sourceError && (
                  <p className="text-[14px] font-[500] text-[var(--white)]">
                    {t("dashboard.photoEditorLoading")}
                  </p>
                )}
                {sourceError && (
                  <p className="text-[14px] font-[500] text-[var(--white)]">
                    {t("dashboard.photoEditorError")}
                  </p>
                )}
              </>
            )}
          </div>

          {cropMode ? (
            <div className="flex items-center gap-[10px]" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={handleCropCancel}
                className="h-[34px] px-[14px] rounded-full text-[13px] font-[600] text-[var(--black)] bg-[var(--solid)] border border-[var(--border)] hover:bg-[var(--hover)] transition-colors duration-150 outline-none"
              >
                {t("dashboard.photoEditorCancel")}
              </button>
              <button
                type="button"
                onClick={handleCropConfirm}
                className="h-[34px] px-[14px] rounded-full text-[13px] font-[600] text-[var(--white)] bg-[var(--color)] hover:bg-[var(--color-shade)] transition-colors duration-150 outline-none"
              >
                {t("dashboard.photoEditorSave")}
              </button>
            </div>
          ) : (
            <p
              className="max-w-[90vw] px-[14px] text-center text-[14px] font-[500] text-[color-mix(in_srgb,var(--primary)_85%,transparent)] truncate cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              {current.name}
            </p>
          )}

          <div
            className="fixed bottom-[20px] start-[20px] z-[100002] flex items-end gap-[10px]"
            onClick={(e) => e.stopPropagation()}
          >
            {mode === "edit" && (
              <EditToolbar
                disabled={toolbarDisabled}
                cropActive={cropMode}
                onFlipHorizontal={() => pushOp({ type: "flipH" })}
                onFlipVertical={() => pushOp({ type: "flipV" })}
                onRotateClockwise={() => pushOp({ type: "rotate", degrees: 90 })}
                onRotateCounterClockwise={() => pushOp({ type: "rotate", degrees: 270 })}
                onCrop={handleCropStart}
              />
            )}

            <AnimatePresence>
              {mode === "edit" && (
                <motion.div
                  key="undo-redo"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="flex items-center h-[38px] gap-[2px] rounded-full bg-[var(--solid)] border border-[var(--border)] shadow-md px-[6px]"
                >
                  <MshTooltip label={t("dashboard.photoUndo")} side="top">
                    <button
                      type="button"
                      aria-label={t("dashboard.photoUndo")}
                      disabled={!currentOps.length || cropMode}
                      onClick={handleUndo}
                      className={`${iconButtonCls} w-[28px] h-[28px] rounded-full hover:bg-[var(--hover)] active:bg-[var(--focus)]`}
                    >
                      <ArrowIcon width={18} height={18} color="var(--primary)" />
                    </button>
                  </MshTooltip>
                  <MshTooltip label={t("dashboard.photoRedo")} side="top">
                    <button
                      type="button"
                      aria-label={t("dashboard.photoRedo")}
                      disabled={!currentRedo.length || cropMode}
                      onClick={handleRedo}
                      className={`${iconButtonCls} w-[28px] h-[28px] rounded-full hover:bg-[var(--hover)] active:bg-[var(--focus)]`}
                    >
                      <ArrowIcon
                        width={18}
                        height={18}
                        color="var(--primary)"
                        className="rotate-180"
                      />
                    </button>
                  </MshTooltip>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {mode === "edit" && edit?.onSave && (
                <motion.div
                  key="cancel-save"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="flex items-center h-[38px] gap-[2px] rounded-full bg-[var(--solid)] border border-[var(--border)] shadow-md p-[4px]"
                >
                  <button
                    type="button"
                    onClick={requestClose}
                    disabled={cropMode}
                    className="h-[30px] px-[12px] rounded-full text-[13px] font-[600] text-[var(--black)] hover:bg-[var(--hover)] active:bg-[var(--focus)] transition-colors duration-150 outline-none disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {t("dashboard.photoEditorCancel")}
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || cropMode}
                    className="h-[30px] px-[12px] rounded-full text-[13px] font-[600] text-[var(--white)] bg-[var(--color)] hover:bg-[var(--color-shade)] transition-colors duration-150 outline-none disabled:opacity-60"
                  >
                    {saving ? t("dashboard.photoEditorSaving") : t("dashboard.photoEditorSave")}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div
            className="fixed top-[calc(20px+var(--sat))] end-[20px] ltr:right-[calc(20px+var(--sar))] rtl:left-[calc(20px+var(--sal))] z-[100002] flex items-center gap-[10px]"
            onClick={(e) => e.stopPropagation()}
          >
            {total > 1 && (
              <div className="flex items-center h-auto gap-[2px] rounded-[14px] bg-[var(--solid)] border border-[var(--border)] shadow-md p-[4px]">
                <button
                  type="button"
                  aria-label={t("agent.imageViewerPrevious", "Previous image")}
                  disabled={cropMode || !hasPrev}
                  onClick={commitPrev}
                  className={`${iconButtonCls} w-[28px] h-[28px] rounded-[10px] hover:bg-[var(--secondary-focus)] active:bg-[var(--focus)]`}
                >
                  <ArrowIcon
                    width={22}
                    height={22}
                    color="var(--primary)"
                    className="rtl:rotate-180"
                  />
                </button>
                <span className="min-w-[40px] text-center text-[16px] font-[500] text-[color-mix(in_srgb,var(--primary)_85%,transparent)] tabular-nums select-none [font-family:var(--jet-font)]">
                  {index + 1}/{total}
                </span>
                <button
                  type="button"
                  aria-label={t("agent.imageViewerNext", "Next image")}
                  disabled={cropMode || !hasNext}
                  onClick={commitNext}
                  className={`${iconButtonCls} w-[28px] h-[28px] rounded-full hover:bg-[var(--hover)] active:bg-[var(--focus)]`}
                >
                  <ArrowIcon
                    width={22}
                    height={22}
                    color="var(--primary)"
                    className="rotate-180 rtl:rotate-0"
                  />
                </button>
              </div>
            )}

            {editable && !compare && (
              <div className="flex items-center h-[38px] gap-[2px] rounded-full bg-[var(--hover)] border border-[var(--focus)] p-[3px]">
                <button
                  type="button"
                  onClick={switchToView}
                  aria-pressed={mode === "view"}
                  className={`h-[30px] px-[10px] rounded-full text-[13px] font-[600] transition-colors duration-150 outline-none ${
                    mode === "view"
                      ? "bg-[var(--color)] text-[var(--white)]"
                      : "text-[var(--black)] hover:text-[var(--primary)]"
                  }`}
                >
                  {t("dashboard.photoViewerTab")}
                </button>
                <button
                  type="button"
                  onClick={switchToEdit}
                  aria-pressed={mode === "edit"}
                  className={`h-[30px] px-[10px] rounded-full text-[13px] font-[600] transition-colors duration-150 outline-none ${
                    mode === "edit"
                      ? "bg-[var(--color)] text-[var(--white)]"
                      : "text-[var(--black)] hover:text-[var(--primary)]"
                  }`}
                >
                  {t("dashboard.photoEditorTab")}
                </button>
              </div>
            )}

            <button
              ref={closeButtonRef}
              type="button"
              onClick={requestClose}
              aria-label={t("agent.imageViewerClose", "Close")}
              className={`${iconButtonCls} w-[38px] h-[38px] bg-[var(--solid)] border border-[var(--border)] rounded-[14px] transition-opacity duration-200 ease hover:bg-[var(--shiny)] active:opacity-20`}
            >
              <CloseIcon width={27} height={27} color="var(--primary)" />
            </button>
          </div>

          {mode === "edit" && !compare && (
            <ThumbnailStrip
              srcs={images.map((img) => img.src)}
              selectedIndex={index}
              disabled={cropMode}
              onSelect={handleSelectThumbnail}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
