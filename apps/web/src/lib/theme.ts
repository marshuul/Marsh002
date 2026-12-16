import { create } from "zustand";

type Mode = "system" | "light" | "dark";

interface ThemeState {
  mode: Mode;
  accent: string | undefined;
  apply: (mode: Mode, accent?: string) => void;
}

function resolve(mode: Mode): boolean {
  if (mode === "system") return window.matchMedia("(prefers-color-scheme: dark)").matches;
  return mode === "dark";
}

export const useTheme = create<ThemeState>((set) => ({
  mode: "system",
  accent: undefined,
  /** Without an accent the theme's own --color is used. */
  apply: (mode, accent) => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolve(mode));
    if (accent) root.style.setProperty("--color", accent);
    else root.style.removeProperty("--color");
    set({ mode, accent });
  },
}));
