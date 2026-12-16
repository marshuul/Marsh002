import { CUSTOM_COLOR_KEYS, type CustomColorSet, type CustomColors } from "@marsh002/core";

/** The palette id used while the person's own colors are active. */
export const CUSTOM_PALETTE_ID = "custom";

const STYLE_ID = "custom-colors";
const STORAGE_KEY = "marsh002_custom_colors";
const HEX = /^#[0-9a-f]{6}$/i;

/** The token each editable color is read from when a palette is the starting point. */
const SOURCE_TOKENS: Record<keyof CustomColorSet, string> = {
  accent: "--color",
  background: "--white",
  panel: "--solid",
  border: "--border",
  text: "--black",
  muted: "--gray",
  link: "--link-color",
  suggestion: "--suggestion-color",
};

export const isHexColor = (value: string): boolean => HEX.test(value);

/** Mixes `amount` (0 to 1) of `other` into `color`. Both are six-digit hex colors. */
export function mixHex(color: string, other: string, amount: number): string {
  const channel = (hex: string, index: number) => Number.parseInt(hex.slice(index, index + 2), 16);
  return `#${[1, 3, 5]
    .map((index) => {
      const mixed = channel(color, index) * (1 - amount) + channel(other, index) * amount;
      return Math.round(mixed).toString(16).padStart(2, "0");
    })
    .join("")}`;
}

/** Eight choices are enough: the in-between tokens are worked out from them. */
function tokens(colors: CustomColorSet): string {
  const { accent, background, panel, border, text, muted, link, suggestion } = colors;
  return Object.entries({
    "--white": background,
    "--solid": panel,
    "--shiny": mixHex(panel, text, 0.07),
    "--border": border,
    "--black": text,
    "--text": text,
    "--primary": text,
    "--primary-shade": mixHex(text, background, 0.2),
    "--gray": muted,
    "--color": accent,
    "--color-shade": mixHex(accent, "#000000", 0.25),
    "--transparency": `${accent}4d`,
    "--transparency-m": `${accent}23`,
    "--out": mixHex(background, accent, 0.25),
    "--in": mixHex(accent, text, 0.4),
    "--link-color": link,
    "--suggestion-color": suggestion,
  })
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
}

function isColorSet(value: unknown): value is CustomColorSet {
  return (
    typeof value === "object" &&
    value !== null &&
    CUSTOM_COLOR_KEYS.every((key) => isHexColor(String((value as Record<string, unknown>)[key])))
  );
}

/** Puts the colors in a style element, so switching between light and dark needs no extra work. */
export function applyCustomColors(colors: CustomColors | null): void {
  let style = document.getElementById(STYLE_ID);
  if (!colors || !isColorSet(colors.light) || !isColorSet(colors.dark)) {
    style?.remove();
    return;
  }
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.append(style);
  }
  const selector = `[data-color="${CUSTOM_PALETTE_ID}"]`;
  style.textContent = `${selector}{${tokens(colors.light)}}.dark${selector}{${tokens(colors.dark)}}`;
}

/** Remembered in the browser too, so the next start has no flash of another palette. */
export function writeStoredCustomColors(colors: CustomColors | null): void {
  try {
    if (colors) localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* localStorage unavailable */
  }
}

export function readStoredCustomColors(): CustomColors | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as CustomColors | null;
  } catch {
    return null;
  }
}

/** Reads a built-in palette from the stylesheet, as the starting point for custom colors. */
export function colorsFromPalette(palette: string): CustomColors {
  const read = (mode: "light" | "dark"): CustomColorSet => {
    const probe = document.createElement("div");
    probe.className = mode;
    probe.dataset.color = palette;
    probe.hidden = true;
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const entries = CUSTOM_COLOR_KEYS.map((key) => {
      const value = style.getPropertyValue(SOURCE_TOKENS[key]).trim().toLowerCase();
      // The production build shortens colors such as #ffffff to #fff.
      const full = /^#[0-9a-f]{3}$/.test(value) ? value.replace(/[0-9a-f]/g, "$&$&") : value;
      return [key, isHexColor(full) ? full : "#808080"];
    });
    probe.remove();
    return Object.fromEntries(entries) as CustomColorSet;
  };
  return { light: read("light"), dark: read("dark") };
}
