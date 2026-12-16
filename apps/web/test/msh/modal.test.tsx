import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MshModal } from "../../src/components/msh";

afterEach(() => {
  window.innerWidth = 1024;
});

function setup(props: Partial<React.ComponentProps<typeof MshModal>> = {}) {
  const onClose = vi.fn();
  render(
    <>
      <button type="button">outside</button>
      <MshModal
        isOpen
        onClose={onClose}
        title="Settings"
        footer={<button type="button">Save</button>}
        {...props}
      >
        <input aria-label="name" />
      </MshModal>
    </>,
  );
  return onClose;
}

describe("MshModal", () => {
  it("renders an accessible dialog with title, body and footer", () => {
    setup({ ariaLabel: "Settings dialog" });
    const dialog = screen.getByRole("dialog", { name: "Settings dialog" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("renders nothing when closed", () => {
    render(
      <MshModal isOpen={false} onClose={() => {}} title="Hidden">
        body
      </MshModal>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves focus inside and returns it to the opener on unmount", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { unmount } = render(
      <MshModal isOpen onClose={() => {}} title="T">
        <input aria-label="first" />
      </MshModal>,
    );
    expect(document.activeElement).not.toBe(opener);
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("focuses the control marked data-autofocus instead of the first focusable", () => {
    render(
      <MshModal isOpen onClose={() => {}} title="Rename">
        <input aria-label="title" data-autofocus />
      </MshModal>,
    );
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "title" }));
  });

  it("closes on Escape and on a backdrop click", () => {
    const onClose = setup();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    const backdrop = screen.getByRole("dialog").parentElement as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("ignores Escape and backdrop clicks when not dismissible", () => {
    const onClose = setup({ dismissible: false });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not close when the dialog itself is clicked", () => {
    const onClose = setup();
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes from the header button", () => {
    const onClose = setup({ closeLabel: "Dismiss" });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("becomes a bottom sheet on narrow screens", () => {
    window.innerWidth = 400;
    setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("rounded-t-");
  });
});
