export const menuSurfaces = {
  blurry: {
    background: "bg-[color-mix(in_srgb,var(--shiny)_80%,transparent)]",
    border: "border-[var(--secondary-hover)]",
    blur: "backdrop-blur-[8px]",
  },
  solid: {
    background: "bg-[var(--solid)]",
    border: "border-[var(--border)]",
    blur: "",
  },
};

export type MenuBackground = keyof typeof menuSurfaces;
