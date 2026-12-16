/** Loads PDF.js on first use, so the app stays small for everyone who never attaches a PDF. */

/** Minimal surface of the PDF.js API this app actually calls. */
export interface PdfJsTextItem {
  str: string;
  /** True when pdf.js's own layout analysis says this item ends a visual line  -  the cheap signal for real line breaks without a full layout engine. */
  hasEOL: boolean;
}
export interface PdfJsTextContent {
  items: PdfJsTextItem[];
}
export interface PdfJsViewport {
  width: number;
  height: number;
}
export interface PdfJsPage {
  getTextContent(): Promise<PdfJsTextContent>;
  getViewport(params: { scale: number }): PdfJsViewport;
  render(params: { canvasContext: CanvasRenderingContext2D; viewport: PdfJsViewport }): {
    promise: Promise<void>;
  };
}
export interface PdfJsDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfJsPage>;
}
export interface PdfJsLib {
  getDocument(params: { data: ArrayBuffer; isEvalSupported: false }): {
    promise: Promise<PdfJsDocument>;
  };
  GlobalWorkerOptions: { workerSrc: string };
}

let loaderPromise: Promise<PdfJsLib> | null = null;

export function loadPdfJs(): Promise<PdfJsLib> {
  loaderPromise ??= Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ])
    .then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib as unknown as PdfJsLib;
    })
    .catch((error: unknown) => {
      // Let the next attachment try again instead of remembering a failed download.
      loaderPromise = null;
      throw error;
    });
  return loaderPromise;
}

/** True for PDF.js's own "this document needs a password" rejection. */
export function isPdfPasswordError(err: unknown): boolean {
  return (
    !!err && typeof err === "object" && (err as { name?: string }).name === "PasswordException"
  );
}
