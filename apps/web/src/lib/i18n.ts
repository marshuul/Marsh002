import { useSyncExternalStore } from "react";
import { strings } from "./strings";

/**
 * A small text lookup with the same call shape as react-i18next, so components read their copy by
 * key. English only for now. Every string can use {{assistant}}, the name chosen in Settings.
 */
export interface TOptions {
  count?: number;
  defaultValue?: string;
  [name: string]: string | number | undefined;
}
export type TFunction = (key: string, fallback?: string | TOptions, options?: TOptions) => string;

function createT(assistant: string): TFunction {
  return (key, fallback, options) => {
    const values = typeof fallback === "object" ? fallback : options;
    const plural =
      values?.count === undefined
        ? undefined
        : strings[`${key}_${values.count === 1 ? "one" : "other"}`];
    const text =
      plural ??
      strings[key] ??
      (typeof fallback === "string" ? fallback : values?.defaultValue) ??
      key;
    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) =>
      name === "assistant" ? assistant : String(values?.[name] ?? match),
    );
  };
}

const i18n = { language: "en", dir: (): "ltr" | "rtl" => "ltr" };
let assistantName = "Assistant";
let snapshot = { t: createT(assistantName), i18n };
const listeners = new Set<() => void>();

/** Changing the name gives `t` a new identity, so memoized text updates too. */
export function setAssistantName(name: string): void {
  if (name === assistantName) return;
  assistantName = name;
  snapshot = { t: createT(name), i18n };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTranslation(): { t: TFunction; i18n: typeof i18n } {
  return useSyncExternalStore(subscribe, () => snapshot);
}
