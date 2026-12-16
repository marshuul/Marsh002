/** The colors themselves live in src/styles/palettes.css, under the same ids. */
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
  { id: "ipon", name: "Ipon", base: "#DCD7BA", shade: "#ABA378" },
  { id: "blue", name: "Blue", base: "#3B82F6", shade: "#1D4ED8" },
  { id: "pink", name: "Pink", base: "#EC4899", shade: "#BE185D" },
  { id: "green", name: "Green", base: "#10B981", shade: "#047857" },
  { id: "red", name: "Red", base: "#EF4444", shade: "#B91C1C" },
  { id: "orange", name: "Orange", base: "#F97316", shade: "#C2410C" },
  { id: "purple", name: "Purple", base: "#8B5CF6", shade: "#6D28D9" },
  { id: "gray", name: "Gray", base: "#71717A", shade: "#3F3F46" },
  { id: "mono", name: "Mono", base: "#D4D4D8", shade: "#71717A" },
  { id: "lumina", name: "Marsh", base: "#8BC9EB", shade: "#4EA0CD" },
  { id: "matter", name: "Amber", base: "#E68E0D", shade: "#C57D10" },
  { id: "plasma", name: "Plasma", base: "#8C9953", shade: "#616B31" },
  { id: "nury", name: "Boreal", base: "#81A1C1", shade: "#4E7DAB" },
  { id: "osaka", name: "Osaka", base: "#509475", shade: "#277653" },
  { id: "retro", name: "Retro", base: "#FAA968", shade: "#C67737" },
  { id: "desert", name: "Desert", base: "#F38D70", shade: "#EE7553" },
  { id: "alone", name: "Alone", base: "#798186", shade: "#5A6266" },
  { id: "tokyo", name: "Verdant", base: "#9ECE6A", shade: "#759F47" },
  { id: "terminalish", name: "Obsidian", base: "#8D8D8D", shade: "#636363" },
  { id: "unashy", name: "Astral", base: "#89B4FA", shade: "#578ADC" },
  { id: "ethernal", name: "Ethereal", base: "#7D82D9", shade: "#474DC3" },
  { id: "forest", name: "Forest", base: "#7FBBB3", shade: "#518F87" },
  { id: "matrix", name: "Matrix", base: "#82FB9C", shade: "#47B45F" },
  { id: "horizon", name: "Horizon", base: "#B59790", shade: "#9B756C" },
  { id: "velora", name: "Velora", base: "#EF8793", shade: "#B95266" },
  { id: "roselle", name: "Roselle", base: "#E9A0BF", shade: "#B9658B" },
  { id: "vesper", name: "Vesper", base: "#C0A0ED", shade: "#9872CF" },
  { id: "nerida", name: "Nerida", base: "#77CDC5", shade: "#41968F" },
  { id: "carmine", name: "Carmine", base: "#F07578", shade: "#BE454D" },
  { id: "ember", name: "Ember", base: "#F08062", shade: "#BB5039" },
  { id: "solstice", name: "Aurelis", base: "#EBC86C", shade: "#B48B38" },
  { id: "tide", name: "Tide", base: "#85D8E2", shade: "#429EAF" },
  { id: "acidrain", name: "Grove", base: "#B0BC86", shade: "#899663" },
  { id: "arcade", name: "Abyss", base: "#7FC5D2", shade: "#4D91A4" },
  { id: "afterparty", name: "Soho", base: "#D7A7BC", shade: "#A77999" },
  { id: "creamsoda", name: "Mousse", base: "#C9A482", shade: "#9D7859" },
  { id: "matchamochi", name: "Cypress", base: "#A4C29A", shade: "#74996B" },
  { id: "inkblot", name: "Haze", base: "#B5A0D8", shade: "#8D74B4" },
  { id: "blacksesame", name: "Saffron", base: "#DCB575", shade: "#B18A4F" },
  { id: "glacier", name: "Blueprint", base: "#8DB2DA", shade: "#5C88B6" },
  { id: "dragonfruit", name: "Garnet", base: "#DFA08D", shade: "#B37466" },
  { id: "witchinghour", name: "Celestial", base: "#91A7DF", shade: "#647DBC" },
  { id: "peacock", name: "Lagoon", base: "#87BDB6", shade: "#558F88" },
  { id: "ultraviolet", name: "Chai", base: "#E2B48E", shade: "#B58A69" },
  { id: "copperpatina", name: "Jade", base: "#7EBDA8", shade: "#4F947F" },
  { id: "licorice", name: "Carbon", base: "#B5BFCD", shade: "#8793A4" },
  { id: "limoncello", name: "Parchment", base: "#C6B17D", shade: "#9B8657" },
  { id: "cherrycola", name: "Clay", base: "#CA9379", shade: "#A46E55" },
] as const satisfies readonly AccentPalette[];

export type AccentPaletteId = (typeof ACCENT_PALETTES)[number]["id"];

export const ACCENT_PALETTE_IDS = ACCENT_PALETTES.map(
  (palette) => palette.id,
) as readonly AccentPaletteId[];
