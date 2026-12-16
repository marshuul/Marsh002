const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;
const ANY_LETTER = /\p{L}/u;

/** Direction of the first strong letter in `text` (the Unicode bidi "first strong" rule). */
export function detectDirection(text: string): "ltr" | "rtl" {
  for (const char of text) {
    if (!ANY_LETTER.test(char)) continue;
    return RTL_LETTER.test(char) ? "rtl" : "ltr";
  }
  return "ltr";
}

/** True when the document is laid out right-to-left. */
export function isDocumentRtl(): boolean {
  return typeof document !== "undefined" && document.documentElement.dir === "rtl";
}
