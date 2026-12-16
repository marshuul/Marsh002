import { describe, expect, it } from "vitest";
import { useTheme } from "../src/lib/theme";

describe("theme store", () => {
  it("applies mode and accent to the document", () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as typeof window.matchMedia;
    useTheme.getState().apply("dark", "#112233");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--color")).toBe("#112233");
    useTheme.getState().apply("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--color")).toBe("");
  });
});
