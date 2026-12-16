type Listener = () => void;

let isDraggingFiles = false;
const listeners = new Set<Listener>();

let dropHandler: ((files: File[]) => void) | null = null;

export const dragDropState = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot(): boolean {
    return isDraggingFiles;
  },
  setDragging(active: boolean): void {
    if (isDraggingFiles === active) return;
    isDraggingFiles = active;
    listeners.forEach((listener) => listener());
  },
  registerDropHandler(handler: (files: File[]) => void): () => void {
    dropHandler = handler;
    return () => {
      if (dropHandler === handler) dropHandler = null;
    };
  },
  dispatchDrop(files: File[]): void {
    dropHandler?.(files);
  },
};
