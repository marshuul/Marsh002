export interface IphoneSafeAreaInsets {
  top: number;
  left: number;
  right: number;
}

/** Mirrors the iPhone-only CSS insets for surfaces positioned in JavaScript. */
export function getIphoneSafeAreaInsets(): IphoneSafeAreaInsets {
  if (typeof document === "undefined" || document.documentElement.dataset.iphone !== "true") {
    return { top: 0, left: 0, right: 0 };
  }

  const style = getComputedStyle(document.documentElement);
  const read = (property: string): number =>
    Math.max(0, Number.parseFloat(style.getPropertyValue(property)) || 0);

  return { top: read("--sat"), left: read("--sal"), right: read("--sar") };
}
