import type { Settings } from "@marsh002/core";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { candyBarState } from "../components/ui/candyBar/candyBarState";
import { readCachedLook, writeCachedLook } from "../lib/cachedSettings";
import { applyCustomColors, writeStoredCustomColors } from "../lib/customColors";
import { setAssistantName } from "../lib/i18n";
import { LOCAL_USER_ID } from "../lib/localUser";
import {
  applyColor,
  applySharpCorners,
  applyTheme,
  applyWorkspaceFont,
  writeStoredColor,
  writeStoredFollowAccent,
  writeStoredSharpCorners,
  writeStoredTheme,
  writeStoredWorkspaceFont,
} from "../lib/preferences";
import { forgetModels } from "../services/models";
import {
  fetchSettings,
  type SettingsResponse,
  saveApiKey,
  saveSettings,
} from "../services/settings";
import type { ProviderId } from "../types/agent";

export interface UserProfile {
  displayName: string;
  language: string;
  agentChatFont: Settings["appearance"]["chatFont"];
  agentChatFontSize: Settings["appearance"]["chatFontSize"];
  agentChatLinkColor: Settings["appearance"]["chatLinkColor"];
  agentChatSuggestionColor: Settings["appearance"]["chatSuggestionColor"];
  agentChatArabicFont: Settings["appearance"]["chatArabicFont"];
}

interface AuthContextType {
  /** Always present: the app has one local user and no sign-in. */
  user: { uid: string };
  /** Null until the local server has answered. */
  userProfile: UserProfile | null;
  loading: boolean;
  settings: Settings;
  keys: SettingsResponse["keys"] | null;
  assistantName: string;
  suggestions: string[];
  /** Increases after every saved change, for things that must re-read server state. */
  settingsVersion: number;
  updateSettings: (update: (current: Settings) => Settings) => void;
  setApiKey: (provider: ProviderId, apiKey: string | null) => Promise<void>;
}

const LOCAL_USER = { uid: LOCAL_USER_ID };
const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

/** Applies the look right away and remembers it, so the next start has no flash of the wrong theme. */
function applyAppearance({
  theme,
  color,
  customColors,
  followAccent,
  sharpCorners,
  workspaceFont,
}: Settings["appearance"]): void {
  applyTheme(theme);
  writeStoredTheme(theme);
  applyCustomColors(customColors);
  writeStoredCustomColors(customColors);
  applyColor(color, followAccent);
  writeStoredColor(color);
  writeStoredFollowAccent(followAccent);
  applySharpCorners(sharpCorners);
  writeStoredSharpCorners(sharpCorners);
  applyWorkspaceFont(workspaceFont);
  writeStoredWorkspaceFont(workspaceFont);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(readCachedLook);
  const [keys, setKeys] = useState<SettingsResponse["keys"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const settingsRef = useRef(settings);
  const loadedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const adopt = useCallback((next: Settings) => {
    settingsRef.current = next;
    setSettings(next);
    setAssistantName(next.assistant.name);
    applyAppearance(next.appearance);
    writeCachedLook(next);
  }, []);

  useEffect(() => {
    let active = true;
    fetchSettings()
      .then((response) => {
        if (!active) return;
        loadedRef.current = true;
        adopt(response.settings);
        setKeys(response.keys);
        setLoading(false);
      })
      .catch((error: unknown) => {
        console.error("[settings] load failed:", error);
        if (active)
          candyBarState.show({
            message: "Couldn't reach the Marsh002 server. Is it running?",
            duration: null,
          });
      });
    return () => {
      active = false;
    };
  }, [adopt]);

  // Follow the system theme while "Sync with System" is selected.
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => applyTheme(settingsRef.current.appearance.theme);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const save = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    return saveSettings(settingsRef.current)
      .then((response) => {
        setKeys(response.keys);
        setSettingsVersion((version) => version + 1);
      })
      .catch((error: unknown) => {
        console.error("[settings] save failed:", error);
        candyBarState.show({ message: "Couldn't save your settings. Please try again." });
      });
  }, []);

  const updateSettings = useCallback(
    (update: (current: Settings) => Settings) => {
      // Saving before the real settings have arrived would overwrite them.
      if (!loadedRef.current) return;
      adopt(update(settingsRef.current));
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void save(), 300);
    },
    [adopt, save],
  );

  // Never lose the last change when the page closes inside the save delay.
  useEffect(() => {
    const flush = () => {
      if (saveTimer.current) void save();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [save]);

  const setApiKey = useCallback(async (provider: ProviderId, apiKey: string | null) => {
    const response = await saveApiKey(provider, apiKey);
    forgetModels();
    setKeys(response.keys);
    setSettingsVersion((version) => version + 1);
  }, []);

  const value = useMemo<AuthContextType>(() => {
    const { chatFont, chatFontSize, chatLinkColor, chatSuggestionColor, chatArabicFont } =
      settings.appearance;
    return {
      user: LOCAL_USER,
      userProfile: loading
        ? null
        : {
            displayName: settings.profile.displayName,
            language: "en",
            agentChatFont: chatFont,
            agentChatFontSize: chatFontSize,
            agentChatLinkColor: chatLinkColor,
            agentChatSuggestionColor: chatSuggestionColor,
            agentChatArabicFont: chatArabicFont,
          },
      loading,
      settings,
      keys,
      settingsVersion,
      updateSettings,
      setApiKey,
      assistantName: settings.assistant.name,
      suggestions: settings.assistant.suggestions,
    };
  }, [settings, keys, loading, settingsVersion, updateSettings, setApiKey]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
