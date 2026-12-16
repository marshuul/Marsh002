import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogBehavior } from "../../hooks/useDialogBehavior";
import { useExitPresence } from "../../hooks/useExitPresence";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { cn } from "../../lib/cn";
import { CloseIcon } from "../Icons";
import { MshSheet } from "./MshSheet";

export interface MshModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** Buttons area pinned below the scrolling content. */
  footer?: ReactNode;
  /** Replaces the close button in the header. */
  headerEnd?: ReactNode;
  /** Tailwind max-width class for the dialog (desktop only). */
  maxWidth?: string;
  hideCloseButton?: boolean;
  /** When false the dialog ignores Escape and backdrop clicks. */
  dismissible?: boolean;
  ariaLabel?: string;
  closeLabel?: string;
  /** Extra classes for the dialog surface. */
  className?: string;
}

/**
 * Accessible modal dialog: focus moves in and returns on close, Tab is trapped, Escape and
 * backdrop clicks close it (unless `dismissible` is false), and it animates in and out.
 * On narrow screens it becomes a bottom sheet.
 */
export function MshModal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  headerEnd,
  maxWidth = "max-w-md",
  hideCloseButton = false,
  dismissible = true,
  ariaLabel,
  closeLabel = "Close",
  className,
}: MshModalProps) {
  const isNarrow = useMediaQuery("(max-width: 540px)");
  const dialogRef = useRef<HTMLDivElement>(null);
  const present = useExitPresence(isOpen);
  const [entered, setEntered] = useState(false);

  useDialogBehavior({ open: isOpen && !isNarrow, dialogRef, onClose, dismissible });

  useEffect(() => {
    if (!isOpen || isNarrow) return setEntered(false);
    // Two frames so the closed styles paint first and the transition actually runs.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [isOpen, isNarrow]);

  if (isNarrow) {
    const sheetProps = { isOpen, onClose, title, footer, headerEnd, hideCloseButton, dismissible };
    return (
      <MshSheet {...sheetProps} ariaLabel={ariaLabel} closeLabel={closeLabel} className={className}>
        {children}
      </MshSheet>
    );
  }

  if (!present) return null;

  return createPortal(
    <div
      {...(!isOpen ? { inert: true } : {})}
      aria-hidden={!isOpen || undefined}
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "fixed inset-0 z-[10000] flex items-center justify-center bg-[var(--overlay)] p-5 backdrop-blur-[4px] transition-opacity duration-200",
        entered ? "opacity-100" : "opacity-0",
        isOpen ? "pointer-events-auto" : "pointer-events-none",
      )}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-full w-full flex-col rounded-3xl border border-[var(--border)] bg-[var(--solid)] shadow-2xl transition-[opacity,transform] duration-200",
          maxWidth,
          entered ? "scale-100 opacity-100" : "scale-[0.96] opacity-0",
          className,
        )}
      >
        <header className="flex min-h-[50px] shrink-0 items-center justify-between px-5 pt-1">
          <h2
            className={cn(
              "text-[20px] font-medium text-[var(--black)]",
              hideCloseButton && "w-full",
            )}
          >
            {title}
          </h2>
          {headerEnd ??
            (!hideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="text-[var(--black)] transition-opacity hover:opacity-60"
              >
                <CloseIcon size={26} />
              </button>
            ))}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5">{children}</div>
        {footer && (
          <div className="shrink-0 rounded-b-3xl border-t border-[var(--border)] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
