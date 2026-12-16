import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogBehavior } from "../../hooks/useDialogBehavior";
import { useExitPresence } from "../../hooks/useExitPresence";
import { cn } from "../../lib/cn";
import { CloseIcon } from "../Icons";

export interface MshSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** Header title. Ignored when `header` is provided. */
  title?: ReactNode;
  /** Replaces the default title row entirely. */
  header?: ReactNode;
  headerEnd?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  hideCloseButton?: boolean;
  dismissible?: boolean;
  ariaLabel?: string;
  closeLabel?: string;
  className?: string;
}

/** A bottom-anchored panel for narrow screens: dimmed backdrop, handle, scrolling body. */
export function MshSheet({
  isOpen,
  onClose,
  title,
  header,
  headerEnd,
  footer,
  children,
  hideCloseButton = false,
  dismissible = true,
  ariaLabel,
  closeLabel = "Close",
  className,
}: MshSheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const present = useExitPresence(isOpen, 260);
  const [entered, setEntered] = useState(false);

  useDialogBehavior({ open: isOpen, dialogRef, onClose, dismissible });

  useEffect(() => {
    if (!isOpen) return setEntered(false);
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  if (!present) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000]" {...(!isOpen ? { inert: true } : {})}>
      <div
        aria-hidden="true"
        onMouseDown={() => dismissible && onClose()}
        className={cn(
          "absolute inset-0 bg-black transition-opacity duration-200",
          entered ? "opacity-55" : "opacity-0",
        )}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className={cn(
          "absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[38px] bg-[var(--solid)] shadow-2xl transition-transform duration-[260ms] ease-out",
          entered ? "translate-y-0" : "translate-y-full",
          className,
        )}
      >
        <div className="mx-auto mt-2 h-1 w-[50px] shrink-0 rounded-full bg-[var(--border)]" />
        {header ?? (
          <header className="flex min-h-[50px] shrink-0 items-center justify-between px-5 pt-1">
            <h2 className="text-[20px] font-medium text-[var(--black)]">{title}</h2>
            {headerEnd ??
              (!hideCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={closeLabel}
                  className="text-[var(--black)] transition-opacity hover:opacity-60"
                >
                  <CloseIcon size={20} />
                </button>
              ))}
          </header>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--solid)] px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
