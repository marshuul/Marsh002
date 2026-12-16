export const WORKSPACE_FONTS = [
  "reddit",
  "playful",
  "bookish",
  "mono",
  "google",
  "outfit",
  "dynapuff",
  "grandstander",
] as const;
export type WorkspaceFont = (typeof WORKSPACE_FONTS)[number];
export const DEFAULT_WORKSPACE_FONT: WorkspaceFont = "playful";

export const WORKSPACE_FONT_STORAGE_KEY = "marsh002_workspace_font";

export const WORKSPACE_FONT_FAMILY: Record<WorkspaceFont, string> = {
  reddit: '"RedditSans", "Tajawal", sans-serif',
  playful: '"Nunito", "Tajawal", sans-serif',
  bookish: '"Crimson Pro", "Tajawal", Georgia, serif',
  mono: '"JetBrains Mono", "Tajawal", monospace',
  google: '"Google Sans", "Tajawal", sans-serif',
  outfit: '"Outfit", "Tajawal", sans-serif',
  dynapuff: '"DynaPuff", "Tajawal", sans-serif',
  grandstander: '"Grandstander", "Tajawal", sans-serif',
};

export function isWorkspaceFont(value: unknown): value is WorkspaceFont {
  return typeof value === "string" && WORKSPACE_FONTS.some((font) => font === value);
}

export function parseWorkspaceFont(value: unknown): WorkspaceFont | null {
  return isWorkspaceFont(value) ? value : null;
}
