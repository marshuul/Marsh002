import { ACCENT_PALETTE_IDS, type AccentPaletteId } from "./accentPalettes";
import { CUSTOM_PALETTE_ID } from "./customColors";
import {
  parseWorkspaceFont,
  WORKSPACE_FONT_STORAGE_KEY,
  type WorkspaceFont,
} from "./workspaceFont";

// ─── Types ───────────────────────────────────────────────────────────────────

export type Theme = "system" | "dark" | "light";

// ─── Constants ───────────────────────────────────────────────────────────────

export const THEME_STORAGE_KEY = "marsh002_theme";
export const COLOR_STORAGE_KEY = "marsh002_color";
export const FOLLOW_ACCENT_STORAGE_KEY = "marsh002_follow_accent";

export const VALID_THEMES: readonly Theme[] = ["system", "dark", "light"];
export type ColorAccent = AccentPaletteId | typeof CUSTOM_PALETTE_ID;
export const VALID_COLORS: readonly ColorAccent[] = [...ACCENT_PALETTE_IDS, CUSTOM_PALETTE_ID];

// ─── DOM Application ─────────────────────────────────────────────────────────

export function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(theme: Theme): void {
  const isDark = theme === "dark" || (theme === "system" && prefersDark());
  document.documentElement.classList.toggle("dark", isDark);
}

export function applyColor(color: string, followAccent: boolean): void {
  document.documentElement.setAttribute("data-color", color);
  // Custom colors include their own surfaces, so they are never replaced by neutral ones.
  const follow = followAccent || color === CUSTOM_PALETTE_ID;
  document.documentElement.setAttribute("data-follow-accent", follow ? "true" : "false");
}

// ─── localStorage ────────────────────────────────────────────────────────────

function readStored<T extends string>(key: string, valid: readonly T[]): T | null {
  try {
    const stored = localStorage.getItem(key);
    if (stored && (valid as readonly string[]).includes(stored)) return stored as T;
  } catch {
    /* localStorage unavailable */
  }
  return null;
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* localStorage unavailable */
  }
}

export function readStoredTheme(): Theme | null {
  return readStored<Theme>(THEME_STORAGE_KEY, VALID_THEMES);
}

export function readStoredColor(): ColorAccent | null {
  return readStored<ColorAccent>(COLOR_STORAGE_KEY, VALID_COLORS);
}

export function readStoredFollowAccent(): boolean | null {
  const stored = readStored<"true" | "false">(FOLLOW_ACCENT_STORAGE_KEY, ["true", "false"]);
  return stored === null ? null : stored === "true";
}

export function writeStoredTheme(theme: Theme): void {
  writeStored(THEME_STORAGE_KEY, theme);
}

export function writeStoredColor(color: string): void {
  writeStored(COLOR_STORAGE_KEY, color);
}

export function writeStoredFollowAccent(followAccent: boolean): void {
  writeStored(FOLLOW_ACCENT_STORAGE_KEY, followAccent ? "true" : "false");
}

// ─── Guest Defaults ──────────────────────────────────────────────────────────

export function getGuestTheme(): Theme {
  return readStoredTheme() ?? "system";
}

export const SHARP_CORNERS_STORAGE_KEY = "marsh002_sharp_corners";
export function applySharpCorners(value: boolean): void {
  document.documentElement.dataset.sharpCorners = String(value);
}
export function applyWorkspaceFont(font: WorkspaceFont): void {
  document.documentElement.dataset.workspaceFont = font;
}
export function readStoredSharpCorners(): boolean | null {
  const stored = readStored(SHARP_CORNERS_STORAGE_KEY, ["true", "false"]);
  return stored === null ? null : stored === "true";
}
export function writeStoredSharpCorners(value: boolean): void {
  writeStored(SHARP_CORNERS_STORAGE_KEY, String(value));
}
export function writeStoredWorkspaceFont(font: WorkspaceFont): void {
  writeStored(WORKSPACE_FONT_STORAGE_KEY, font);
}
export function readStoredWorkspaceFont(): WorkspaceFont | null {
  try {
    return parseWorkspaceFont(localStorage.getItem(WORKSPACE_FONT_STORAGE_KEY));
  } catch {
    return null;
  }
}
