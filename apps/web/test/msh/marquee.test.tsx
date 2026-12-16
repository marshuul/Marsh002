import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MshMarqueeText } from "../../src/components/msh";

describe("MshMarqueeText", () => {
  it("renders the text accessibly and exposes it as a title", () => {
    const { container } = render(<MshMarqueeText text="A very long conversation title" />);
    expect(
      screen.getByText("A very long conversation title", { selector: ".sr-only" }),
    ).toBeTruthy();
    expect(container.firstElementChild?.getAttribute("title")).toBe(
      "A very long conversation title",
    );
  });

  it("does not duplicate the text when it fits", () => {
    const { container } = render(<MshMarqueeText text="Short" />);
    const copies = Array.from(
      container.querySelectorAll("span[aria-hidden], div[aria-hidden] span"),
    );
    const visible = copies.filter((el) => !el.className.includes("hidden"));
    expect(visible).toHaveLength(1);
  });

  it("sets right-to-left direction for RTL text", () => {
    const { container } = render(<MshMarqueeText text="مرحبا بالعالم" />);
    expect(container.firstElementChild?.getAttribute("dir")).toBe("rtl");
  });
});
