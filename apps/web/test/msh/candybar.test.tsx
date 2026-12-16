import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { candybar, MshCandybarHost } from "../../src/components/msh";

beforeEach(() => candybar.clear());
afterEach(() => candybar.clear());

describe("candybar store", () => {
  it("shows bars with sensible defaults", () => {
    candybar.show({ message: "Saved" });
    const [item] = candybar.getSnapshot();
    expect(item).toMatchObject({
      message: "Saved",
      theme: "regular",
      closable: true,
      duration: 2000,
    });
  });

  it("refreshes a duplicate message instead of adding another bar", () => {
    candybar.show({ message: "Copied" });
    candybar.show({ message: "Copied" });
    candybar.show({ message: "Copied" });
    expect(candybar.getSnapshot()).toHaveLength(1);
    expect(candybar.getSnapshot()[0]?.stackCount).toBe(3);
  });

  it("evicts the oldest bar once three are visible", async () => {
    for (const message of ["one", "two", "three", "four"]) candybar.show({ message });
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    expect(candybar.getSnapshot().map((item) => item.message)).toEqual(["two", "three", "four"]);
  });

  it("dismisses one bar or all of them", () => {
    const id = candybar.show({ message: "a" });
    candybar.show({ message: "b" });
    candybar.dismiss(id);
    expect(candybar.getSnapshot().map((item) => item.message)).toEqual(["b"]);
    candybar.clear();
    expect(candybar.getSnapshot()).toHaveLength(0);
  });
});

describe("MshCandybarHost", () => {
  it("renders bars announced politely and removes them when dismissed", async () => {
    render(<MshCandybarHost />);
    act(() => void candybar.show({ message: "Chat deleted", duration: null }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("Chat deleted");
    expect(status.getAttribute("aria-live")).toBe("polite");

    act(() => candybar.clear());
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(screen.queryByText("Chat deleted")).toBeNull();
  });

  it("clears every bar on Escape", async () => {
    render(<MshCandybarHost />);
    act(() => {
      candybar.show({ message: "x", duration: null });
    });
    await screen.findByText("x");
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(candybar.getSnapshot()).toHaveLength(0);
  });
});
