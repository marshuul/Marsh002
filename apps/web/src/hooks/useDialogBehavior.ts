import { type RefObject, useEffect, useRef } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogBehaviorOptions {
  open: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** When false, Escape does not close the dialog. */
  dismissible?: boolean;
}

/**
 * Shared dialog behavior: Escape to close, focus moves into the dialog when it opens,
 * Tab stays inside it, and focus returns to the previously focused element on close.
 * Mark the control that should receive initial focus with `data-autofocus`; otherwise the first
 * focusable element does. Add `data-autofocus-skip` to exclude a control from that default.
 */
export function useDialogBehavior({
  open,
  dialogRef,
  onClose,
  dismissible = true,
}: DialogBehaviorOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !dismissible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismissible]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => !el.hasAttribute("data-autofocus-skip"),
        )
      : [];
    const preferred = focusables.find(
      (el) => el.hasAttribute("data-autofocus") || el.hasAttribute("autofocus"),
    );
    (preferred ?? focusables[0] ?? dialog)?.focus();

    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", trapTab, true);
    return () => {
      document.removeEventListener("keydown", trapTab, true);
      previouslyFocused?.focus?.();
    };
  }, [open, dialogRef]);
}
