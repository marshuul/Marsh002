export interface AccentPalette {
  /** Stable saved preference key, independent of the display name. */
  id: string;
  name: string;
  /** Colors used by the customization swatch preview. */
  base: string;
  shade: string;
}

export const DEFAULT_ACCENT_PALETTE_ID = "ipon";

export const ACCENT_PALETTES = [
  { id: "ipon", name: "Sand", base: "#DCD7BA", shade: "#ABA378" },
  { id: "blue", name: "Blue", base: "#3B82F6", shade: "#1D4ED8" },
  { id: "pink", name: "Pink", base: "#EC4899", shade: "#BE185D" },
  { id: "green", name: "Green", base: "#10B981", shade: "#047857" },
  { id: "red", name: "Red", base: "#EF4444", shade: "#B91C1C" },
  { id: "orange", name: "Orange", base: "#F97316", shade: "#C2410C" },
  { id: "purple", name: "Purple", base: "#8B5CF6", shade: "#6D28D9" },
  { id: "gray", name: "Gray", base: "#71717A", shade: "#3F3F46" },
  { id: "mono", name: "Mono", base: "#D4D4D8", shade: "#71717A" },
] as const satisfies readonly AccentPalette[];

export type AccentPaletteId = (typeof ACCENT_PALETTES)[number]["id"];

export const ACCENT_PALETTE_IDS = ACCENT_PALETTES.map(
  (palette) => palette.id,
) as readonly AccentPaletteId[];
