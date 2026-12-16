import { FileAttachmentError } from "./fileAttachmentError";

/** Extracts plain text from a .docx file, entirely client-side via mammoth. */
export async function extractDocx(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value.trim();
  } catch {
    throw new FileAttachmentError("corrupt", "Could not read that Word document.");
  }
}
