import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BranchSwitcher } from "../src/components/BranchSwitcher";
import { EditMessageComposer } from "../src/components/EditMessageComposer";

afterEach(cleanup);

describe("BranchSwitcher", () => {
  it("shows the position and disables the ends", () => {
    const onNext = vi.fn();
    render(<BranchSwitcher index={0} total={3} onPrevious={vi.fn()} onNext={onNext} />);
    expect(screen.getByText("1 / 3")).toBeTruthy();
    expect((screen.getByLabelText("Previous version") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Next version"));
    expect(onNext).toHaveBeenCalledOnce();
  });
});

describe("EditMessageComposer", () => {
  it("saves trimmed text with Enter and cancels with Escape", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<EditMessageComposer initialValue="hello" onSave={onSave} onCancel={onCancel} />);
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "  hello world  " } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSave).toHaveBeenCalledWith("hello world");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("does not save empty text", () => {
    const onSave = vi.fn();
    render(<EditMessageComposer initialValue="x" onSave={onSave} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "   " } });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(onSave).not.toHaveBeenCalled();
  });
});
