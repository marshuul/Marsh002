import type { PastedContent } from "../../../../types/agent";

/** Above either threshold, a paste is treated as an attachment instead of inline text. */
const CHAR_THRESHOLD = 1900;
const LINE_THRESHOLD = 25;

function countLines(text: string): number {
  return text.split(/\r\n|\r|\n/).length;
}

/**
 * Builds a `PastedContent` from freshly-pasted clipboard text when it's big
 * enough to warrant its own attachment card, or null when it's small enough
 * to just paste inline as usual.
 */
export function extractPastedContent(text: string): PastedContent | null {
  const charCount = text.length;
  const lineCount = countLines(text);
  if (charCount < CHAR_THRESHOLD && lineCount < LINE_THRESHOLD) return null;
  return { id: crypto.randomUUID(), text, charCount, lineCount };
}

/** Recomputes char/line counts after the text has been edited in the viewer, keeping its id. */
export function measurePastedContent(text: string, id: string): PastedContent {
  return { id, text, charCount: text.length, lineCount: countLines(text) };
}

/** True when `text` exactly matches a paste already in `existing`  -  used to reject duplicates. */
export function isDuplicatePaste(existing: PastedContent[], text: string): boolean {
  return existing.some((p) => p.text === text);
}

/** Placeholder passed to PastedContentModal while it's closed, so it can stay mounted for its own transition. */
export const EMPTY_PASTED_CONTENT: PastedContent = {
  id: "",
  text: "",
  charCount: 0,
  lineCount: 0,
};

/**
 * Hard ceiling on any block title, regardless of word count  -  a "3 words"
 * rule alone doesn't help when a single word (or a filename with no spaces
 * at all) is itself extremely long, so every title gets this cap applied on
 * top of whatever word-based truncation already ran.
 */
const MAX_TITLE_CHARS = 30;

function capTitleLength(title: string): string {
  if (title.length <= MAX_TITLE_CHARS) return title;
  return `${title.slice(0, MAX_TITLE_CHARS - 1).trimEnd()}…`;
}

/** First three words of the pasted text, used as the attachment card's title. */
export function pasteTitle(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 3);
  if (words.length === 0) return "Pasted text…";
  return capTitleLength(`${words.join(" ")}…`);
}

/**
 * Resolves the display title for every item in a list, appending " (2)",
 * " (3)", etc. to any that share the exact same base title (first three
 * words) as one earlier in the list  -  same idea as a file manager numbering
 * duplicate filenames. Scoped to whatever list is passed in (one composer
 * tray, or one message's pasted blocks), not across the whole conversation.
 */
export function resolvePasteTitles(items: PastedContent[]): Map<string, string> {
  const counts = new Map<string, number>();
  const resolved = new Map<string, string>();
  for (const item of items) {
    // File-derived pastes (uploaded txt/docx/pptx/PDF) show their actual
    // filename rather than the "first three words" heuristic meant for
    // manual copy-pastes  -  but a long filename needs the same char cap.
    const base = capTitleLength(item.sourceFileName || pasteTitle(item.text));
    const occurrence = (counts.get(base) ?? 0) + 1;
    counts.set(base, occurrence);
    resolved.set(item.id, occurrence === 1 ? base : `${base} (${occurrence})`);
  }
  return resolved;
}

/** Human-readable byte size, e.g. "1.9 KB". */
export function formatPasteSize(text: string): string {
  const bytes = new Blob([text]).size;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

const FILENAME_ADJECTIVES = [
  "quiet",
  "amber",
  "swift",
  "coral",
  "misty",
  "cedar",
  "lunar",
  "vivid",
];
const FILENAME_NOUNS = [
  "note",
  "draft",
  "excerpt",
  "passage",
  "clip",
  "extract",
  "record",
  "brief",
];

/** A professional-looking, randomized filename for a downloaded pasted-content .txt file. */
export function randomPasteFilename(): string {
  const adjective = FILENAME_ADJECTIVES[Math.floor(Math.random() * FILENAME_ADJECTIVES.length)];
  const noun = FILENAME_NOUNS[Math.floor(Math.random() * FILENAME_NOUNS.length)];
  const suffix = Math.random().toString(36).slice(2, 8);
  return `marsh002-${adjective}-${noun}-${suffix}.txt`;
}
