import type { KeyboardEvent } from "react";

/**
 * Shared composer-textarea behavior  -  auto-resize plus the auto-pair /
 * smart-backspace / Tab-to-skip-closer logic. Originally lived inline in
 * ChatInput.tsx; extracted so the message-edit textarea gets byte-identical
 * behavior instead of a second, potentially-drifting copy.
 */

const AUTO_PAIRS: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  '"': '"',
  "`": "`",
};
const CLOSERS = new Set([")", "]", "}", '"', "'", "`"]);
const isWordChar = (c?: string) => !!c && /[A-Za-z0-9؀-ۿÀ-ɏ]/.test(c);

/**
 * Start index of the word run immediately before `pos`  -  a trailing run of
 * whitespace (if any), then the word run before it. Mirrors standard editor
 * "delete word backward" semantics (what Ctrl+Backspace is supposed to do).
 */
function wordBackwardStart(value: string, pos: number): number {
  let i = pos;
  while (i > 0 && /\s/.test(value[i - 1])) i--;
  while (i > 0 && !/\s/.test(value[i - 1])) i--;
  return i;
}

/** Grows a textarea to fit its content, up to `maxHeight` px. */
export function growTextarea(el: HTMLTextAreaElement, maxHeight = 200): void {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
}

/**
 * Handles auto-pairing brackets/quotes, smart backspace over a pair, and
 * Tab-to-skip-past-a-closer. Callers should check submit-on-Enter themselves
 * FIRST (submit semantics differ per caller) and only call this afterward.
 * Returns true if the event was handled (caller should do nothing further).
 */
export function handleComposerKeyDown(
  e: KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  setValue: (v: string) => void,
  regrow: () => void,
): boolean {
  const el = e.currentTarget;
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  const key = e.key;

  // Ctrl+Backspace: delete the previous word ourselves rather than trust the
  // browser's native "delete word backward" editing command  -  it doesn't
  // fire reliably in every environment, silently degrading to a plain
  // single-character backspace instead. Explicit beats implicit here; this
  // always takes priority over the smart-pair-backspace logic below it.
  if (key === "Backspace" && e.ctrlKey) {
    e.preventDefault();
    const deleteFrom = start === end ? wordBackwardStart(value, start) : start;
    const newValue = value.slice(0, deleteFrom) + value.slice(end);
    setValue(newValue);
    requestAnimationFrame(() => {
      el.setSelectionRange(deleteFrom, deleteFrom);
      regrow();
    });
    return true;
  }

  if (key === "Tab" && start === end && CLOSERS.has(value[start])) {
    e.preventDefault();
    const pos = start + 1;
    el.setSelectionRange(pos, pos);
    return true;
  }

  if (start === end && (key === ")" || key === "]" || key === "}" || key === '"' || key === "`")) {
    if (value[start] === key) {
      e.preventDefault();
      const pos = start + 1;
      el.setSelectionRange(pos, pos);
      return true;
    }
  }

  if (start === end && key === "'") {
    if (value[start] === "'") {
      e.preventDefault();
      const pos = start + 1;
      el.setSelectionRange(pos, pos);
      return true;
    }
    const before = value[start - 1];
    const after = value[start];
    if (isWordChar(before) || isWordChar(after)) {
      return false;
    }
    e.preventDefault();
    const newValue = value.slice(0, start) + "''" + value.slice(end);
    setValue(newValue);
    requestAnimationFrame(() => {
      el.setSelectionRange(start + 1, start + 1);
      regrow();
    });
    return true;
  }

  if (start === end && (key === "(" || key === "[" || key === "{" || key === '"' || key === "`")) {
    e.preventDefault();
    const close = AUTO_PAIRS[key];
    const newValue = value.slice(0, start) + key + close + value.slice(end);
    setValue(newValue);
    requestAnimationFrame(() => {
      el.setSelectionRange(start + 1, start + 1);
      regrow();
    });
    return true;
  }

  if (key === "Backspace" && start === end && start > 0) {
    const before = value[start - 1];
    const after = value[start];
    const pairMap: Record<string, string> = {
      ...AUTO_PAIRS,
      "'": "'",
    };
    if (pairMap[before] === after) {
      e.preventDefault();
      const newValue = value.slice(0, start - 1) + value.slice(start + 1);
      setValue(newValue);
      requestAnimationFrame(() => {
        el.setSelectionRange(start - 1, start - 1);
        regrow();
      });
      return true;
    }
  }

  return false;
}
