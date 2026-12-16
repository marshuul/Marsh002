import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MshDropdown, type MshDropdownItem } from "../../src/components/msh";

afterEach(() => {
  window.innerWidth = 1024;
});

function setup(
  items: MshDropdownItem[],
  props: Partial<React.ComponentProps<typeof MshDropdown>> = {},
) {
  render(
    <MshDropdown items={items} trigger={<button type="button">Open menu</button>} {...props} />,
  );
  return screen.getByRole("button", { name: "Open menu" });
}

const open = (trigger: HTMLElement) => fireEvent.click(trigger);

describe("MshDropdown", () => {
  it("opens from the trigger and lists its items", () => {
    const trigger = setup([
      { key: "a", label: "Alpha" },
      { key: "b", label: "Beta" },
    ]);
    expect(screen.queryByRole("menu")).toBeNull();
    open(trigger);
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getAllByRole("menuitem").map((el) => el.textContent)).toEqual(["Alpha", "Beta"]);
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("runs an item's action and closes the menu", async () => {
    const onClick = vi.fn();
    const onOpenChange = vi.fn();
    const trigger = setup([{ key: "a", label: "Alpha", onClick }], { onOpenChange });
    open(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Alpha" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("keeps the menu open when an item sets keepOpen", () => {
    const trigger = setup([{ key: "a", label: "Alpha", keepOpen: true, onClick: () => {} }]);
    open(trigger);
    fireEvent.click(screen.getByRole("menuitem"));
    expect(screen.getByRole("menu").hasAttribute("inert")).toBe(false);
  });

  it("does not run disabled items", () => {
    const onClick = vi.fn();
    const trigger = setup([{ key: "a", label: "Alpha", disabled: true, onClick }]);
    open(trigger);
    fireEvent.click(screen.getByRole("menuitem"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("closes on Escape and on an outside click", async () => {
    const trigger = setup([{ key: "a", label: "Alpha" }]);
    open(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    open(trigger);
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("renders separators, destructive items and checkbox items with the right roles", () => {
    const trigger = setup([
      { key: "a", label: "Check me", checked: true },
      { key: "s", separator: true },
      { key: "d", label: "Delete", variant: "destructive" },
    ]);
    open(trigger);
    const checkbox = screen.getByRole("menuitemcheckbox", { name: "Check me" });
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitem", { name: "Delete" }).className).toContain(
      "text-[var(--error-text)]",
    );
  });

  it("renders links for items with an href", () => {
    const trigger = setup([{ key: "a", label: "Docs", href: "https://example.com" }]);
    open(trigger);
    expect(screen.getByRole("menuitem", { name: "Docs" }).tagName).toBe("A");
  });

  it("filters a searchable menu and shows an empty state", () => {
    const trigger = setup(
      [
        { key: "a", label: "Anthropic" },
        { key: "o", label: "OpenAI" },
      ],
      { searchable: true },
    );
    open(trigger);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "open" } });
    expect(screen.getAllByRole("menuitem").map((el) => el.textContent)).toEqual(["OpenAI"]);
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText("No results found")).toBeTruthy();
  });

  it("moves the highlight with arrow keys and activates with Enter", () => {
    const onPick = vi.fn();
    const trigger = setup(
      [
        { key: "a", label: "Alpha", onClick: () => {} },
        { key: "b", label: "Beta", onClick: onPick },
      ],
      { searchable: true },
    );
    open(trigger);
    const search = screen.getByRole("searchbox");
    const first = search.getAttribute("aria-activedescendant");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(search.getAttribute("aria-activedescendant")).not.toBe(first);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onPick).toHaveBeenCalledOnce();
  });

  it("opens a submenu on click when configured to", () => {
    const onChild = vi.fn();
    const trigger = setup([
      {
        key: "more",
        label: "More",
        submenu: { openOn: "click", items: [{ key: "c", label: "Child", onClick: onChild }] },
      },
    ]);
    open(trigger);
    expect(screen.queryByRole("menuitem", { name: "Child" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Child" }));
    expect(onChild).toHaveBeenCalledOnce();
  });

  it("supports a controlled open state", () => {
    const { rerender } = render(
      <MshDropdown
        open
        items={[{ key: "a", label: "Alpha" }]}
        trigger={<button type="button">t</button>}
      />,
    );
    expect(screen.getByRole("menu")).toBeTruthy();
    rerender(
      <MshDropdown
        open={false}
        items={[{ key: "a", label: "Alpha" }]}
        trigger={<button type="button">t</button>}
      />,
    );
  });

  it("calls onTriggerClick instead of toggling when provided", () => {
    const onTriggerClick = vi.fn();
    const trigger = setup([{ key: "a", label: "Alpha" }], { onTriggerClick });
    open(trigger);
    expect(onTriggerClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("uses a bottom sheet on narrow screens", () => {
    window.innerWidth = 400;
    const onClick = vi.fn();
    const trigger = setup([{ key: "a", label: "Alpha", onClick }], {
      title: "Actions",
      showCancel: true,
    });
    open(trigger);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Alpha" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("can force the floating panel on narrow screens", () => {
    window.innerWidth = 400;
    const trigger = setup([{ key: "a", label: "Alpha" }], { forceDropdown: true });
    open(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("drills into submenus in the mobile sheet", () => {
    window.innerWidth = 400;
    const onChild = vi.fn();
    const trigger = setup([
      {
        key: "more",
        label: "More",
        submenu: { items: [{ key: "c", label: "Child", onClick: onChild }] },
      },
    ]);
    open(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "More" }));
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Child" }));
    expect(onChild).toHaveBeenCalledOnce();
  });
});

describe("MshDropdown cleanup", () => {
  it("removes its portal content after closing", async () => {
    const trigger = setup([{ key: "a", label: "Alpha" }]);
    open(trigger);
    open(trigger);
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(document.querySelector("[data-msh-dropdown-panel]")).toBeNull();
  });
});
