import { FileAttachmentError } from "./fileAttachmentError";
import { compressCanvasToJpeg } from "./imageAttachment";
import { isPdfPasswordError, loadPdfJs, type PdfJsPage, type PdfJsTextItem } from "./pdfjsLoader";

/** Cap on how many pages we'll even look at  -  bounds extraction time on an absurdly long PDF. */
const MAX_PDF_PAGES_PROCESSED = 40;
/** How many rasterized pages we'll offer for the vision fallback  -  matches MAX_IMAGES_PER_MESSAGE. */
const MAX_PDF_FALLBACK_PAGES = 3;
/** Longest side for a rasterized page  -  same target as a compressed photo. */
const RASTER_TARGET_DIMENSION = 1024;

export interface PdfRasterPage {
  dataUrl: string;
  mimeType: string;
  size: number;
  pageNumber: number;
}

export type PdfExtractionResult =
  | { kind: "text"; text: string; truncatedPages: boolean }
  | { kind: "images"; pages: PdfRasterPage[]; truncatedPages: boolean };

/** Heuristic for "this PDF actually has a text layer worth using" vs. "this is a scan." */
function hasEnoughText(text: string, processedPages: number): boolean {
  return text.length >= Math.max(30, processedPages * 15);
}

/** Above this ratio of unmapped-glyph characters, the text layer is treated as broken rather than real. */
const GARBLED_CHAR_RATIO = 0.15;

/**
 * Fraction of `text` that's made of characters signaling a missing font
 * encoding (no ToUnicode CMap) rather than real content  -  Private Use Area
 * code points and the Unicode replacement character. This is the actual
 * signature of a PDF whose math/physics/SVT symbols decode to glyph garbage:
 * pdf.js can only recover a character when the PDF says what Unicode
 * codepoint a glyph maps to, and fonts embedded without that mapping (common
 * in papers exported from equation editors or older LaTeX toolchains)
 * fall back to these ranges. No amount of text-extraction cleverness fixes
 * this  -  the mapping doesn't exist in the file  -  so it's used purely to
 * detect the case and route it to the vision fallback below instead of
 * silently handing the model garbage.
 */
function garbledRatio(text: string): number {
  if (text.length === 0) return 0;
  let bad = 0;
  let total = 0;
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    total++;
    const code = ch.codePointAt(0) ?? 0;
    const isPrivateUse =
      (code >= 0xe000 && code <= 0xf8ff) ||
      (code >= 0xf0000 && code <= 0xffffd) ||
      (code >= 0x100000 && code <= 0x10fffd);
    if (isPrivateUse || code === 0xfffd) bad++;
  }
  return total === 0 ? 0 : bad / total;
}

/** True when the extracted text is both long enough and clean enough to use as-is. */
function isUsableText(text: string, processedPages: number): boolean {
  return hasEnoughText(text, processedPages) && garbledRatio(text) < GARBLED_CHAR_RATIO;
}

/**
 * Reconstructs one page's text with real line breaks instead of a single
 * space-joined blob  -  uses pdf.js's own per-item `hasEOL` layout signal
 * (already computed during text extraction, previously discarded) rather
 * than a hand-rolled position heuristic.
 */
function reconstructPageText(items: PdfJsTextItem[]): string {
  let raw = "";
  for (const item of items) {
    raw += item.str;
    raw += item.hasEOL ? "\n" : " ";
  }
  return raw
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

async function rasterizePage(page: PdfJsPage, pageNumber: number): Promise<PdfRasterPage> {
  const base = page.getViewport({ scale: 1 });
  const scale = RASTER_TARGET_DIMENSION / Math.max(base.width, base.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new FileAttachmentError("corrupt", "Could not render that PDF page.");
  await page.render({ canvasContext: ctx, viewport }).promise;
  const { dataUrl, size } = compressCanvasToJpeg(canvas);
  return { dataUrl, mimeType: "image/jpeg", size, pageNumber };
}

/**
 * Tiered PDF handling, cheapest first:
 *  1. Try the embedded text layer (pdf.js `getTextContent`)  -  free, covers
 *     the vast majority of real documents (anything exported from Word,
 *     Docs, Canva, a typed paper, etc).
 *  2. If there's effectively no text (a scanned/photographed PDF) OR the text
 *     that IS there is mostly unmapped-glyph garbage (a broken font
 *     encoding  -  common in math/physics/SVT PDFs whose equation symbols have
 *     no ToUnicode mapping), rasterize up to `remainingImageSlots` pages and
 *     hand them back for the existing image/vision pipeline  -  no OCR step
 *     (see project decision log: every OCR path available turned out to cost
 *     more, in cash or UX, than just treating a scan like a photographed
 *     page).
 */
export async function extractPdf(
  file: File,
  remainingImageSlots: number,
  requestedPageNumbers?: readonly number[],
): Promise<PdfExtractionResult> {
  const pdfjs = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: arrayBuffer, isEvalSupported: false }).promise;
  } catch (err) {
    if (isPdfPasswordError(err)) {
      throw new FileAttachmentError("encrypted", "This PDF is password-protected.");
    }
    throw new FileAttachmentError("corrupt", "Could not read that PDF.");
  }

  if (doc.numPages < 1) {
    throw new FileAttachmentError("empty", "That PDF has no pages.");
  }

  const pagesToScan = Math.min(doc.numPages, MAX_PDF_PAGES_PROCESSED);
  let combined = "";
  for (let i = 1; i <= pagesToScan; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    combined += reconstructPageText(content.items) + "\n\n";
  }
  const trimmed = combined.trim();
  const truncatedByPageCap = doc.numPages > pagesToScan;

  if (isUsableText(trimmed, pagesToScan)) {
    return { kind: "text", text: trimmed, truncatedPages: truncatedByPageCap };
  }

  // No usable text layer  -  either a scan or a broken font encoding. Fall
  // back to images, bounded by both our own per-PDF cap and whatever image
  // slots are still free in this message.
  if (remainingImageSlots <= 0) {
    throw new FileAttachmentError(
      "image_slots_full",
      "This looks like a scanned document, but the image limit for this message is already reached.",
    );
  }
  const fallbackPageNumbers = (
    requestedPageNumbers?.length
      ? requestedPageNumbers.filter((pageNumber) => pageNumber >= 1 && pageNumber <= doc.numPages)
      : Array.from(
          { length: Math.min(doc.numPages, MAX_PDF_FALLBACK_PAGES) },
          (_, index) => index + 1,
        )
  ).slice(0, remainingImageSlots);
  const pages: PdfRasterPage[] = [];
  for (const pageNumber of fallbackPageNumbers) {
    const page = await doc.getPage(pageNumber);
    pages.push(await rasterizePage(page, pageNumber));
  }
  return {
    kind: "images",
    pages,
    truncatedPages: doc.numPages > fallbackPageNumbers.length,
  };
}
