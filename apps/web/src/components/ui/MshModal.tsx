import type React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CloseIcon from "../../assets/icons/close/CloseIcon";
import { useExitPresence } from "../../hooks/useExitPresence";
import { cn } from "../../lib/utils";
import { MshSheet } from "./MshSheet";

type SnapTarget = "full" | "half" | "dismiss";

interface MshModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerEnd?: React.ReactNode;
  maxWidth?: string;
  zIndexClassName?: string;
  hideCloseButton?: boolean;
  dismissible?: boolean;
  fullHeight?: boolean;
  ariaLabel?: string;
  closeLabel?: string;
  containedContent?: boolean;
  dialogClassName?: string;
  mobileDialogClassName?: string;
  mobileHandleClassName?: string;
}

interface MobileBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerEnd?: React.ReactNode;
  hideCloseButton?: boolean;
  dismissible?: boolean;
  dialogRef: React.RefObject<HTMLDivElement | null>;
  ariaLabel?: string;
  closeLabel?: string;
  containedContent?: boolean;
  dialogClassName?: string;
  handleClassName?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

type DisplayMode = "floating" | "fullheight";

const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  headerEnd,
  hideCloseButton,
  dismissible,
  dialogRef,
  ariaLabel,
  closeLabel,
  containedContent = false,
  dialogClassName,
  handleClassName,
}) => {
  return (
    <MshSheet
      isOpen={isOpen}
      onClose={onClose}
      dismissible={dismissible}
      dialogRef={dialogRef}
      dialogRole
      dialogLabel={ariaLabel}
      shellClassName={cn(
        `inset-x-0 rounded-t-[38px] max-h-[calc(88dvh-var(--sat))] [&_button]:!outline-none [&_a]:!outline-none ${containedContent ? "h-[calc(88dvh-var(--sat))]" : ""}`,
        dialogClassName,
      )}
      backgroundClassName="bg-[var(--solid)]"
      handleClassName={cn("w-[50px] h-[4px] bg-[var(--border)]", handleClassName)}
      backdropClassName="bg-[var(--overlay-solid)]"
      backdropMaxOpacity={0.55}
      header={
        <header className="w-full min-h-[50px] flex items-center justify-between shrink-0 px-[20px] pt-[4px]">
          <h2
            className={`text-[20px] font-[500] text-[var(--black)] ${hideCloseButton ? "w-full" : ""}`}
          >
            {title}
          </h2>
          {headerEnd ??
            (!hideCloseButton && (
              <button
                onClick={onClose}
                aria-label={closeLabel}
                className="outline-none text-[var(--gray)] transition-opacity hover:opacity-60"
              >
                <CloseIcon color="var(--black)" width={20} height={20} />
              </button>
            ))}
        </header>
      }
      contentScrollable={!containedContent}
      bodyClassName={
        containedContent ? "" : `px-[20px] pt-[12px] ${footer ? "pb-[12px]" : "pb-[90px]"}`
      }
      footer={
        footer && (
          <div
            className="modal-footer-buttons shrink-0 bg-[var(--solid)] pt-[16px]"
            style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
          >
            {footer}
          </div>
        )
      }
    >
      {children}
    </MshSheet>
  );
};

export const MshModal: React.FC<MshModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  headerEnd,
  maxWidth = "max-w-sm",
  zIndexClassName = "z-[10000]",
  hideCloseButton = false,
  dismissible = true,
  fullHeight = false,
  ariaLabel,
  closeLabel,
  containedContent = false,
  dialogClassName,
  mobileDialogClassName,
  mobileHandleClassName,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("floating");
  const [isMobile, setIsMobile] = useState(false);
  const [entered, setEntered] = useState(false);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const present = useExitPresence(isOpen);

  useEffect(() => {
    if (isMobile) return;
    if (!isOpen) {
      setEntered(false);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [isOpen, isMobile]);

  const prevIsOpenRef = useRef(false);

  useLayoutEffect(() => {
    const wasOpen = prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;

    if (isOpen && !wasOpen) {
      setIsMobile(window.innerWidth <= 540);
      setDisplayMode("floating");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onResize = () => setIsMobile(window.innerWidth <= 540);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose, dismissible]);

  useEffect(() => {
    if (!isOpen || !mounted) return;
    const dialog = dialogRef.current;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;

    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => !el.hasAttribute("data-modal-skip-autofocus"),
        )
      : [];
    const autofocus = focusables.find((el) => el.hasAttribute("autofocus"));
    (autofocus ?? focusables[0] ?? dialog)?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      restoreFocusRef.current?.focus?.();
    };
  }, [isOpen, mounted, isMobile]);

  useEffect(() => {
    if (fullHeight || containedContent) return;
    if (!isOpen) return;
    const el = scrollRef.current;
    if (!el) return;

    const check = () => {
      if (!isOpenRef.current) return;

      const mobile = window.innerWidth <= 540;
      setIsMobile(mobile);

      if (mobile) {
        setDisplayMode("fullheight");
        return;
      }
      const dialog = dialogRef.current;
      if (!dialog) return;

      const prevMaxH = dialog.style.maxHeight;
      const prevH = dialog.style.height;
      dialog.style.maxHeight = "none";
      dialog.style.height = "auto";

      const naturalHeight = dialog.scrollHeight;

      dialog.style.maxHeight = prevMaxH;
      dialog.style.height = prevH;

      const budget = window.innerHeight - 40;
      setDisplayMode(naturalHeight > budget ? "fullheight" : "floating");
    };

    let raf = 0;
    const debouncedCheck = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(check);
    };

    check();

    const ro = new ResizeObserver(debouncedCheck);
    ro.observe(el);
    const mo = new MutationObserver(debouncedCheck);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener("resize", debouncedCheck);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", debouncedCheck);
    };
  }, [isOpen, fullHeight, containedContent]);

  if (!present) return null;

  if (isMobile) {
    return (
      <MobileBottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title={title}
        footer={footer}
        headerEnd={headerEnd}
        hideCloseButton={hideCloseButton}
        dismissible={dismissible}
        dialogRef={dialogRef}
        ariaLabel={ariaLabel}
        closeLabel={closeLabel}
        containedContent={containedContent}
        dialogClassName={mobileDialogClassName}
        handleClassName={mobileHandleClassName}
      >
        {children}
      </MobileBottomSheet>
    );
  }

  const isFullHeight = fullHeight ? false : displayMode === "fullheight";

  if (!mounted) return null;
  return createPortal(
    <div
      {...(!isOpen ? { inert: true } : {})}
      aria-hidden={!isOpen || undefined}
      className={`fixed inset-0 ${zIndexClassName} flex items-center justify-center pl-[var(--sal)] pr-[var(--sar)] bg-[var(--overlay)] backdrop-blur-[4px] transition-opacity duration-200 ease ${
        !isFullHeight
          ? "py-[20px] pt-[calc(20px+var(--sat))] pb-[calc(20px+54px+env(safe-area-inset-bottom,0px))] lg:pb-[20px]"
          : ""
      } ${entered ? "opacity-100" : "opacity-0"} ${
        isOpen ? "pointer-events-auto" : "pointer-events-none"
      }`}
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        style={{
          willChange: "transform",
          ...(isFullHeight ? { height: "100dvh" } : undefined),
        }}
        className={cn(
          `relative [app-region:no-drag] bg-[var(--solid)] flex flex-col outline-none [&_button]:!outline-none [&_a]:!outline-none shadow-2xl ${
            isMobile && isFullHeight ? "" : maxWidth
          } w-full ${containedContent ? "h-[min(720px,calc(100dvh-40px))]" : ""} ${fullHeight ? "self-stretch" : ""} ${
            isFullHeight
              ? `rounded-none${isMobile ? "" : " border-x border-[var(--border)]"}`
              : "max-h-full border border-[var(--border)] rounded-3xl"
          } ${
            isFullHeight
              ? `transition-opacity duration-200 ease ${entered ? "opacity-100" : "opacity-0"}`
              : `transition-[opacity,transform] duration-200 ease ${entered ? "opacity-100 scale-100" : "opacity-0 scale-[0.96]"}`
          }`,
          dialogClassName,
        )}
      >
        <header
          className={`w-full h-auto min-h-[50px] items-center justify-between flex shrink-0 px-[20px] pt-[4px] ${
            isFullHeight ? "sticky top-0 z-10 bg-[var(--solid)] min-h-[calc(50px+var(--sat))]" : ""
          }`}
          style={isFullHeight ? { paddingTop: "var(--sat)" } : undefined}
        >
          <h2
            className={`text-[20px] font-[500] text-[var(--black)] ${hideCloseButton ? "w-full" : ""}`}
          >
            {title}
          </h2>
          {headerEnd ??
            (!hideCloseButton && (
              <button
                onClick={onClose}
                aria-label={closeLabel}
                className="outline-none text-[var(--gray)] transition-opacity hover:opacity-60"
              >
                <CloseIcon color="var(--black)" width={26} height={26} />
              </button>
            ))}
        </header>

        <div
          ref={scrollRef}
          data-modal-scroll
          className={
            containedContent
              ? "flex-1 min-h-0 overflow-hidden"
              : "flex-1 min-h-0 overflow-y-auto px-[20px] pt-[12px] pb-[20px]"
          }
        >
          {children}
        </div>

        {footer && (
          <div
            className={`modal-footer-buttons ${
              isFullHeight ? "shrink-0 sticky bottom-0 z-10 bg-[var(--solid)]" : "shrink-0"
            }`}
            style={isFullHeight ? { paddingBottom: "env(safe-area-inset-bottom, 0px)" } : undefined}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
