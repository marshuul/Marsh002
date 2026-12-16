import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MshTooltip } from "../../src/components/msh";

const isVisible = (el: HTMLElement) => el.className.includes("opacity-100");

describe("MshTooltip", () => {
  it("shows on hover and hides on leave", () => {
    render(
      <MshTooltip label="Copy">
        <button type="button">target</button>
      </MshTooltip>,
    );
    const tooltip = screen.getByRole("tooltip");
    expect(isVisible(tooltip)).toBe(false);
    const button = screen.getByRole("button", { name: "target" });
    fireEvent.mouseEnter(button);
    expect(isVisible(tooltip)).toBe(true);
    expect(tooltip.textContent).toBe("Copy");
    fireEvent.mouseLeave(button);
    expect(isVisible(tooltip)).toBe(false);
  });

  it("also shows on keyboard focus", () => {
    render(
      <MshTooltip label="Edit">
        <button type="button">target</button>
      </MshTooltip>,
    );
    fireEvent.focus(screen.getByRole("button"));
    expect(isVisible(screen.getByRole("tooltip"))).toBe(true);
  });

  it("renders only its children when disabled", () => {
    render(
      <MshTooltip label="Nope" disabled>
        <button type="button">target</button>
      </MshTooltip>,
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("stays hidden while forceHide is set", () => {
    render(
      <MshTooltip label="Hidden" forceHide>
        <button type="button">target</button>
      </MshTooltip>,
    );
    fireEvent.mouseEnter(screen.getByRole("button"));
    expect(isVisible(screen.getByRole("tooltip"))).toBe(false);
  });

  it("can hide after a click until the pointer leaves", () => {
    render(
      <MshTooltip label="Hi" closeOnClick>
        <button type="button">target</button>
      </MshTooltip>,
    );
    const button = screen.getByRole("button");
    fireEvent.mouseEnter(button);
    fireEvent.click(button);
    expect(isVisible(screen.getByRole("tooltip"))).toBe(false);
  });

  it("honors controlled visibility", () => {
    render(
      <MshTooltip label="Controlled" open>
        <span>anchor</span>
      </MshTooltip>,
    );
    expect(isVisible(screen.getByRole("tooltip"))).toBe(true);
  });
});
