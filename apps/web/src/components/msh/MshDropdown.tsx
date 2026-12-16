import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useExitPresence } from "../../hooks/useExitPresence";
import type { MshDropdownProps } from "./dropdownTypes";
import { MshDropdownPanel } from "./MshDropdownPanel";
import { MshDropdownSheet } from "./MshDropdownSheet";

const MOBILE_BREAKPOINT = 768;

const isNarrowViewport = (): boolean =>
  typeof window !== "undefined" && window.innerWidth < MOBILE_BREAKPOINT;

/**
 * Dropdown menu. On desktop it is a floating panel that positions itself below or above the
 * trigger, supports keyboard navigation, search and nested submenus; on narrow screens the same
 * items open as a bottom sheet. Use `items` to describe the menu declaratively.
 */
export function MshDropdown({
  trigger,
  items,
  mobileItems,
  forceDropdown = false,
  onTriggerClick,
  placement = "auto",
  align = "start",
  maxHeight,
  id,
  title,
  showCancel = false,
  searchable,
  searchPlaceholder,
  background = "blurry",
  header,
  footer,
  iconPosition = "start",
  onOpenChange,
  open: controlledOpen,
  closeOnScroll = true,
  itemClassName,
  panelClassName,
  triggerClassName,
}: MshDropdownProps) {
  const treeId = useId();
  const triggerRef = useRef<HTMLDivElement>(null);
  const [localOpen, setLocalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const isOpen = controlledOpen ?? localOpen;
  const present = useExitPresence(isOpen);

  // A temporary controlled menu must not reopen from stale local state.
  useEffect(() => {
    if (controlledOpen !== undefined) setLocalOpen(false);
  }, [controlledOpen]);

  useLayoutEffect(() => {
    if (isOpen) setIsMobile(isNarrowViewport());
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onResize = () => setIsMobile(isNarrowViewport());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isOpen]);

  // The wrapper is not focusable itself, so expose menu semantics on the trigger's real control.
  useEffect(() => {
    const control = triggerRef.current?.querySelector<HTMLElement>("button, a, [tabindex]");
    control?.setAttribute("aria-haspopup", "menu");
    control?.setAttribute("aria-expanded", String(isOpen));
  }, [isOpen]);

  const open = (): void => {
    setIsMobile(isNarrowViewport());
    setLocalOpen(true);
    onOpenChange?.(true);
  };
  const close = useCallback((): void => {
    setLocalOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the wrapper delegates clicks from its interactive child */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users activate the child button, which bubbles a click */}
      <div
        ref={triggerRef}
        style={{ display: "inline-flex" }}
        className={triggerClassName}
        onClick={(event) => {
          event.stopPropagation();
          if (onTriggerClick) return onTriggerClick();
          if (isOpen) close();
          else open();
        }}
      >
        {typeof trigger === "function" ? trigger(isOpen) : trigger}
      </div>

      {present &&
        (isMobile && !forceDropdown ? (
          <MshDropdownSheet
            isOpen={isOpen}
            items={mobileItems ?? items}
            title={title}
            onClose={close}
            showCancel={showCancel}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            background={background}
            itemClassName={itemClassName}
          />
        ) : (
          <MshDropdownPanel
            isOpen={isOpen}
            items={items}
            triggerRef={triggerRef}
            onClose={close}
            align={align}
            placement={placement}
            maxHeight={maxHeight}
            panelId={id}
            treeId={treeId}
            path={treeId}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            background={background}
            header={header}
            footer={footer}
            iconPosition={iconPosition}
            itemClassName={itemClassName}
            panelClassName={panelClassName}
            closeOnScroll={closeOnScroll}
          />
        ))}
    </>
  );
}
