import type {
  ChatArabicFont,
  ChatColorOption,
  ChatFont,
  ChatFontSize,
} from "../contexts/SettingsContext";

/**
 * For single-script previews only (the option rows in ConversationSection).
 * The `--chat-font-*` variables are bare family names so index.css can splice
 * the Arabic pick in behind them, so the generic fallback is appended here
 * instead. Never use these for a real message body — mixed Arabic/Latin text
 * needs the class-based stack (see CHAT_MIXED_FONT_CLASS below), where the
 * generic sits after the Arabic family rather than ahead of it.
 */
export const CHAT_FONT_FAMILY: Record<ChatFont, string> = {
  normal: "var(--chat-font-normal), sans-serif",
  playful: "var(--chat-font-playful), sans-serif",
  bookish: "var(--chat-font-bookish), serif",
  mono: "var(--chat-font-mono), monospace",
  google: "var(--chat-font-google), sans-serif",
  outfit: "var(--chat-font-outfit), sans-serif",
  dynapuff: "var(--chat-font-dynapuff), sans-serif",
  grandstander: "var(--chat-font-grandstander), sans-serif",
};

export function resolveChatFontFamily(font: ChatFont | undefined): string {
  return CHAT_FONT_FAMILY[font ?? "normal"];
}

/** Scopes `--default-font` (see index.css) to the chosen option for a subtree. */
export function resolveChatFontClassName(font: ChatFont | undefined): string {
  return `chat-font-${font ?? "normal"}`;
}

export const CHAT_FONT_SIZE_ZOOM: Record<ChatFontSize, number> = {
  small: 0.8,
  normal: 1,
  big: 1.2,
};

/** Scopes `zoom` (see index.css) to the chosen size for a subtree. */
export function resolveChatFontSizeClassName(size: ChatFontSize | undefined): string {
  return `chat-text-${size ?? "normal"}`;
}

/**
 * "default" -> undefined (no override; Markdown.tsx's own `var(--link-color)`
 * / `var(--suggestion-color)` from index.css stands, already theme-aware).
 * "2"/"3"/"4" -> a reference to the matching `--link-color-N` /
 * `--suggestion-color-N` variable (also defined per-theme in index.css),
 * so the override itself stays theme-aware without any JS/hex involved.
 */
export function resolveChatLinkColorValue(option: ChatColorOption | undefined): string | undefined {
  if (!option || option === "default") return undefined;
  return `var(--link-color-${option})`;
}

export function resolveChatSuggestionColorValue(
  option: ChatColorOption | undefined,
): string | undefined {
  if (!option || option === "default") return undefined;
  return `var(--suggestion-color-${option})`;
}

/** Scopes `--font-tajawal` (see index.css) to the chosen Arabic option for a subtree. */
export function resolveChatArabicFontClassName(font: ChatArabicFont | undefined): string {
  return `chat-font-ar-${font ?? "tajawal"}`;
}

/** Single-script previews only — same caveat as CHAT_FONT_FAMILY above. */
export const CHAT_FONT_ARABIC_FAMILY: Record<ChatArabicFont, string> = {
  tajawal: "var(--chat-font-arabic-tajawal), sans-serif",
  amiri: "var(--chat-font-arabic-amiri), serif",
};

/**
 * Combines the selected Latin font with the selected Arabic font (see the
 * `.agent-msg-content` rule in index.css) so mixed-script text — Arabic and
 * French/English in the same response — renders each character in the right
 * typeface instead of one script winning for the whole message.
 */
export const CHAT_MIXED_FONT_CLASS = "agent-msg-content";
