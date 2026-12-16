/**
 * Top-level dispatch for the "Upload File" composer flow: validates, routes
 * to the right per-format extractor, and wraps the result into the app's
 * existing attachment shapes  -  a `PastedContent` (txt/docx/pptx, and PDFs
 * with a real text layer) or `PendingImage[]` (scanned PDFs, no text layer  -
 * rasterized pages routed through the same vision pipeline images already
 * use). Every format is extracted entirely client-side; the original file
 * bytes never leave the browser.
 */

import type { PastedContent } from "../../../../types/agent";
import { extractDocx } from "./extractDocx";
import { extractPdf } from "./extractPdf";
import { extractPptx } from "./extractPptx";
import { FileAttachmentError } from "./fileAttachmentError";
import type { PendingImage } from "./imageAttachment";

export { FileAttachmentError };

/** Hard client-side per-message cap. The server applies plan-specific limits. */
export const MAX_FILES_PER_MESSAGE = 3;

/** Source-file size guards, before we even try to parse anything. */
const MAX_TEXT_SOURCE_BYTES = 10 * 1024 * 1024; // txt/docx/pptx
const MAX_PDF_SOURCE_BYTES = 25 * 1024 * 1024;

/** Extracted text longer than this is truncated (with a notice) before being attached  -  bounds per-message token cost on a huge document. */
const MAX_EXTRACTED_CHARS = 16_000;

/**
 * Extracted text at or above this length counts as "a lot of tokens" and
 * burns 1 of the daily file quota, same as a vision fallback  -  below it, the
 * file is cheap enough to just ride along like a normal typed message and
 * costs nothing extra. ~4,000 chars ≈ 1,000 tokens at the usual ~4 chars/token
 * approximation  -  good enough for a threshold, no real tokenizer needed.
 */
const FREE_TEXT_CHAR_THRESHOLD = 4_000;

const SUPPORTED_TEXT_EXTENSIONS = new Set(["txt", "docx", "pptx"]);
const LEGACY_EXTENSIONS = new Set(["doc", "ppt"]);

export type FileProcessResult =
  | {
      kind: "text";
      pastedContent: PastedContent;
      truncatedChars: boolean;
      truncatedPages: boolean;
      /** True when this attachment burns 1 of the daily file quota (large text) rather than riding free like a normal message. */
      chargeable: boolean;
    }
  | {
      kind: "images";
      images: PendingImage[];
      truncatedPages: boolean;
      /** Vision fallbacks always cost real tokens  -  always chargeable. */
      chargeable: true;
    };

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

function toPastedContent(
  file: File,
  text: string,
  sourceFileId: string,
): { pastedContent: PastedContent; truncatedChars: boolean; chargeable: boolean } {
  const truncatedChars = text.length > MAX_EXTRACTED_CHARS;
  const finalText = truncatedChars ? text.slice(0, MAX_EXTRACTED_CHARS) : text;
  const chargeable = finalText.length >= FREE_TEXT_CHAR_THRESHOLD;
  return {
    truncatedChars,
    chargeable,
    pastedContent: {
      id: crypto.randomUUID(),
      text: finalText,
      charCount: finalText.length,
      lineCount: finalText.split(/\r\n|\r|\n/).length,
      sourceFileName: file.name,
      sourceFileId,
      chargeable,
    },
  };
}

/**
 * Processes one attached file end to end. `remainingImageSlots` is however
 * many image slots are still free in the composer's current message (a
 * scanned PDF's rasterized pages share that same per-message image cap with
 * directly-attached photos)  -  pass 0 to force an immediate, clear rejection
 * instead of silently truncating a scan down to zero pages.
 */
export async function processAttachedFile(
  file: File,
  remainingImageSlots: number,
  requestedPdfPageNumbers?: readonly number[],
  existingSourceFileId?: string,
): Promise<FileProcessResult> {
  const ext = getExtension(file.name);
  // One id per uploaded file, shared by every attachment it produces (all
  // pages of a rasterized scan, or the single paste)  -  see sourceFileId's
  // doc comment in types/agent.ts for why this exists alongside the filename.
  const sourceFileId = existingSourceFileId ?? crypto.randomUUID();

  if (LEGACY_EXTENSIONS.has(ext)) {
    throw new FileAttachmentError(
      "legacy_format",
      "Legacy .doc/.ppt formats aren't supported  -  please save as .docx/.pptx.",
    );
  }

  if (ext === "pdf") {
    if (file.size > MAX_PDF_SOURCE_BYTES) {
      throw new FileAttachmentError("too_large", "That PDF is too large.");
    }
    const result = await extractPdf(file, remainingImageSlots, requestedPdfPageNumbers);
    if (result.kind === "images") {
      const images: PendingImage[] = result.pages.map((p) => ({
        id: crypto.randomUUID(),
        name: `${file.name}  -  page ${p.pageNumber}`,
        mimeType: p.mimeType,
        size: p.size,
        dataUrl: p.dataUrl,
        sourceFileName: file.name,
        sourceFileId,
        sourcePageNumber: p.pageNumber,
      }));
      return {
        kind: "images",
        images,
        truncatedPages: result.truncatedPages,
        chargeable: true,
      };
    }
    const { pastedContent, truncatedChars, chargeable } = toPastedContent(
      file,
      result.text,
      sourceFileId,
    );
    return {
      kind: "text",
      pastedContent,
      truncatedChars,
      truncatedPages: result.truncatedPages,
      chargeable,
    };
  }

  if (!SUPPORTED_TEXT_EXTENSIONS.has(ext)) {
    throw new FileAttachmentError(
      "invalid_type",
      "Please choose a .txt, .docx, .pptx, or .pdf file.",
    );
  }
  if (file.size > MAX_TEXT_SOURCE_BYTES) {
    throw new FileAttachmentError("too_large", "That file is too large.");
  }

  let text: string;
  if (ext === "txt") {
    text = (await file.text()).trim();
  } else if (ext === "docx") {
    text = await extractDocx(file);
  } else {
    text = await extractPptx(file);
  }

  if (!text) {
    throw new FileAttachmentError("empty", "That file doesn't seem to have any text in it.");
  }

  const { pastedContent, truncatedChars, chargeable } = toPastedContent(file, text, sourceFileId);
  return { kind: "text", pastedContent, truncatedChars, truncatedPages: false, chargeable };
}
