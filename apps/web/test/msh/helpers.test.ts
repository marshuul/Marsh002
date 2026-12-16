import { describe, expect, it } from "vitest";
import { cn } from "../../src/lib/cn";
import { detectDirection } from "../../src/lib/direction";
import { isInSubmenuCorridor } from "../../src/lib/dropdownGeometry";

describe("cn", () => {
  it("joins truthy class names", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
});

describe("detectDirection", () => {
  it("uses the first strong letter", () => {
    expect(detectDirection("Hello")).toBe("ltr");
    expect(detectDirection("مرحبا")).toBe("rtl");
    expect(detectDirection("123 שלום")).toBe("rtl");
    expect(detectDirection("")).toBe("ltr");
  });
});

describe("isInSubmenuCorridor", () => {
  const destination = new DOMRect(300, 100, 200, 160);
  it("accepts a pointer heading toward the submenu", () => {
    expect(isInSubmenuCorridor({ x: 250, y: 150 }, { x: 200, y: 150 }, destination)).toBe(true);
  });
  it("rejects a pointer moving away from it", () => {
    expect(isInSubmenuCorridor({ x: 100, y: 600 }, { x: 200, y: 150 }, destination)).toBe(false);
  });
});
