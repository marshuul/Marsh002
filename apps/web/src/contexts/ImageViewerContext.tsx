import type React from "react";
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ImageViewerCompareOptions,
  ImageViewerEditOptions,
  ImageViewerImage,
} from "../components/ui/ImageViewer";

let imageViewerModule: Promise<typeof import("../components/ui/ImageViewer")> | undefined;
export function preloadImageViewer() {
  return (imageViewerModule ??= import("../components/ui/ImageViewer"));
}
const ImageViewer = lazy(preloadImageViewer);

export type { ImageViewerCompareOptions, ImageViewerEditOptions, ImageViewerImage };

export interface ImageViewerPayload {
  images: ImageViewerImage[];
  startIndex: number;
  sourceEl: HTMLElement;
  edit?: ImageViewerEditOptions;
  compare?: ImageViewerCompareOptions;
}

interface ImageViewerContextType {
  openImageViewer: (
    images: ImageViewerImage[],
    startIndex: number,
    sourceEl: HTMLElement,
    edit?: ImageViewerEditOptions,
    compare?: ImageViewerCompareOptions,
  ) => void;
}

const ImageViewerContext = createContext<ImageViewerContextType>({
  openImageViewer: () => {},
});

export const useImageViewer = () => useContext(ImageViewerContext);

export const ImageViewerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [payload, setPayload] = useState<ImageViewerPayload | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [session, setSession] = useState(0);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openFrameRef = useRef<number | null>(null);

  const openImageViewer = useCallback(
    (
      images: ImageViewerImage[],
      startIndex: number,
      sourceEl: HTMLElement,
      edit?: ImageViewerEditOptions,
      compare?: ImageViewerCompareOptions,
    ) => {
      if (!images.length) return;
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
      if (openFrameRef.current !== null) cancelAnimationFrame(openFrameRef.current);
      setPayload({
        images,
        startIndex: Math.max(0, Math.min(images.length - 1, Math.trunc(startIndex) || 0)),
        sourceEl,
        edit,
        compare,
      });
      setSession((value) => value + 1);
      setMounted(true);
      openFrameRef.current = requestAnimationFrame(() => {
        openFrameRef.current = null;
        setIsOpen(true);
      });
    },
    [],
  );

  const close = useCallback(() => {
    if (openFrameRef.current !== null) cancelAnimationFrame(openFrameRef.current);
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    setIsOpen(false);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setMounted(false);
      setPayload(null);
    }, 300);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
      if (openFrameRef.current !== null) cancelAnimationFrame(openFrameRef.current);
    };
  }, []);

  const value = useMemo(() => ({ openImageViewer }), [openImageViewer]);
  return (
    <ImageViewerContext.Provider value={value}>
      {children}
      {mounted && payload && (
        <Suspense fallback={null}>
          <ImageViewer
            key={session}
            isOpen={isOpen}
            onClose={close}
            images={payload.images}
            startIndex={payload.startIndex}
            sourceEl={payload.sourceEl}
            edit={payload.edit}
            compare={payload.compare}
          />
        </Suspense>
      )}
    </ImageViewerContext.Provider>
  );
};
