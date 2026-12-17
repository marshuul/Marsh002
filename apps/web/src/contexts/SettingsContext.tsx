import type { Settings } from "@marsh002/core";
import { createContext, type Dispatch, type SetStateAction, useCallback, useMemo } from "react";
import { useAuth } from "./AuthContext";

/** True while Settings uses its small-screen layout. */
export const CompactSettingsContext = createContext(false);

type Appearance = Settings["appearance"];
export type AppSettings = Pick<
  Appearance,
  | "theme"
  | "color"
  | "customColors"
  | "followAccent"
  | "sharpCorners"
  | "workspaceFont"
  | "floatingSidebar"
  | "startBackground"
  | "startGlow"
  | "startSuggestions"
  | "thinkingGlow"
>;
export type AgentAppearanceSettings = Pick<
  Appearance,
  | "chatFont"
  | "chatFontSize"
  | "chatLinkColor"
  | "chatSuggestionColor"
  | "chatArabicFont"
  | "thinkingWords"
  | "showOrb"
>;

export type ChatFont = Appearance["chatFont"];
export type ChatFontSize = Appearance["chatFontSize"];
/** "default" is the theme's own color; "2"/"3"/"4" pick one of the extra swatches. */
export type ChatColorOption = Appearance["chatLinkColor"];
export type ChatArabicFont = Appearance["chatArabicFont"];

/** Both hooks edit one slice of the saved appearance, and every change is saved right away. */
function useAppearance<T extends object>(): [Appearance, Dispatch<SetStateAction<T>>] {
  const { settings, updateSettings } = useAuth();
  const update = useCallback<Dispatch<SetStateAction<T>>>(
    (action) =>
      updateSettings((current) => ({
        ...current,
        appearance: {
          ...current.appearance,
          ...(typeof action === "function"
            ? (action as (previous: T) => T)(current.appearance as unknown as T)
            : action),
        },
      })),
    [updateSettings],
  );
  return [settings.appearance, update];
}

export function useAppSettings() {
  const [pendingSettings, setPendingSettings] = useAppearance<AppSettings>();
  return useMemo(
    () => ({ pendingSettings, setPendingSettings }),
    [pendingSettings, setPendingSettings],
  );
}

export function useAgentAppearanceSettings() {
  const [pendingAgentAppearanceSettings, setPendingAgentAppearanceSettings] =
    useAppearance<AgentAppearanceSettings>();
  return useMemo(
    () => ({ pendingAgentAppearanceSettings, setPendingAgentAppearanceSettings }),
    [pendingAgentAppearanceSettings, setPendingAgentAppearanceSettings],
  );
}
