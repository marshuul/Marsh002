/** Shared error type for the whole file-attachment pipeline (txt/docx/pptx/pdf)  -  each code maps to one MshCandybar message in ChatInput. */
export class FileAttachmentError extends Error {
  code:
    | "invalid_type"
    | "legacy_format"
    | "too_large"
    | "corrupt"
    | "encrypted"
    | "empty"
    | "image_slots_full";
  constructor(code: FileAttachmentError["code"], message: string) {
    super(message);
    this.code = code;
  }
}
