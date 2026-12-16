import { FileAttachmentError } from "./fileAttachmentError";

/** DrawingML namespace  -  `<a:t>` (text run) and `<a:p>` (paragraph) live here inside every slideN.xml. */
const DRAWINGML_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";

const SLIDE_PATH_RE = /^ppt\/slides\/slide(\d+)\.xml$/;

function textForSlide(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const paragraphs = doc.getElementsByTagNameNS(DRAWINGML_NS, "p");
  const lines: string[] = [];
  for (const p of Array.from(paragraphs)) {
    const runs = p.getElementsByTagNameNS(DRAWINGML_NS, "t");
    const line = Array.from(runs)
      .map((t) => t.textContent ?? "")
      .join("");
    if (line.trim()) lines.push(line);
  }
  return lines.join("\n");
}

/**
 * Extracts plain text from a .pptx file, entirely client-side: unzips with
 * JSZip and pulls text runs (`<a:t>`) out of each slide's XML in slide-number
 * order. No off-the-shelf "mammoth for pptx" exists, so this is a small,
 * purpose-built parser rather than a full OOXML library  -  good enough for
 * reading back what's actually on the slides, not a faithful re-render.
 */
export async function extractPptx(file: File): Promise<string> {
  const JSZip = (await import("jszip")).default;
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new FileAttachmentError("corrupt", "Could not read that PowerPoint file.");
  }

  const slideEntries = Object.keys(zip.files)
    .map((path) => {
      const match = SLIDE_PATH_RE.exec(path);
      return match ? { path, index: parseInt(match[1], 10) } : null;
    })
    .filter((entry): entry is { path: string; index: number } => entry !== null)
    .sort((a, b) => a.index - b.index);

  if (slideEntries.length === 0) {
    throw new FileAttachmentError("corrupt", "Could not read that PowerPoint file.");
  }

  const slideTexts: string[] = [];
  for (const { path, index } of slideEntries) {
    const xml = await zip.files[path].async("text");
    const text = textForSlide(xml);
    if (text) slideTexts.push(`Slide ${index}:\n${text}`);
  }

  return slideTexts.join("\n\n").trim();
}
