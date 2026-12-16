import { create } from "zustand";

type Mode = "system" | "light" | "dark";

interface ThemeState {
  mode: Mode;
  accent: string;
  apply: (mode: Mode, accent: string) => void;
}

function resolve(mode: Mode): boolean {
  if (mode === "system") return window.matchMedia("(prefers-color-scheme: dark)").matches;
  return mode === "dark";
}

export const useTheme = create<ThemeState>((set) => ({
  mode: "system",
  accent: "#8b5cf6",
  apply: (mode, accent) => {
    document.documentElement.classList.toggle("dark", resolve(mode));
    document.documentElement.style.setProperty("--accent", accent);
    set({ mode, accent });
  },
}));
