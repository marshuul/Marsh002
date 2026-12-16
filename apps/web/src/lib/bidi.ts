const AR = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF";
const ARABIC_RE = new RegExp(`[${AR}]`);
const ARABIC_COUNT_RE = new RegExp(`[${AR}]`, "g");
const ALPHA_RE = new RegExp(`[a-zA-Z${AR}]`, "g");

export function containsArabic(text: string | undefined | null): boolean {
  return !!text && ARABIC_RE.test(text);
}

export function detectDir(text: string | undefined | null, arabicThreshold = 0.4): "rtl" | "ltr" {
  if (!text) return "ltr";
  const arabic = (text.match(ARABIC_COUNT_RE) ?? []).length;
  const alpha = (text.match(ALPHA_RE) ?? []).length;
  if (alpha === 0) return "ltr";
  return arabic / alpha > arabicThreshold ? "rtl" : "ltr";
}

export interface BiDiProps {
  dir: "rtl" | "ltr";
  className: string;
}

export function bidiProps(text: string | undefined | null): BiDiProps {
  return containsArabic(text)
    ? { dir: "rtl", className: "font-tajawal" }
    : { dir: "ltr", className: "" };
}

export function chatBidiProps(text: string | undefined | null, arabicThreshold = 0.4): BiDiProps {
  const dir = detectDir(text, arabicThreshold);
  return dir === "rtl" ? { dir: "rtl", className: "font-tajawal" } : { dir: "ltr", className: "" };
}

export function isolateBidiValue(value: unknown): string {
  const text = String(value ?? "");
  if (!text) return text;
  // A numeric value has no strong character, so give it an explicit LTR base.
  // Names and titles choose their own direction using a first-strong isolate.
  return `${typeof value === "number" ? "\u2066" : "\u2068"}${text}\u2069`;
}
