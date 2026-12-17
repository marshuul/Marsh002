import { SearchIcon } from "lucide-react";
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ArrowIcon from "../../assets/icons/arrow/ArrowIcon";
import BottomIcon from "../../assets/icons/bottom/BottomIcon";
import CloseIcon from "../../assets/icons/close/CloseIcon";
import WarningIcon from "../../assets/icons/warning/WarningIcon";
import { useDropdownScrollLock } from "../../hooks/useDropdownScrollLock";
import { useExitPresence } from "../../hooks/useExitPresence";
import { useMobileDropdownSubmenus } from "../../hooks/useMobileDropdownSubmenus";
import { useMshDropdownNavigation } from "../../hooks/useMshDropdownNavigation";
import { useSubmenuPointerIntent } from "../../hooks/useSubmenuPointerIntent";
import { calcSubmenuCoords, isInDropdownBranch } from "../../lib/dropdownSubmenu";
import { useTranslation } from "../../lib/i18n";
import { getIphoneSafeAreaInsets } from "../../lib/iphoneSafeArea";
import DropdownScrollArea from "./DropdownScrollArea";
import { MshSheet } from "./MshSheet";
import MshTooltip from "./MshTooltip";
import { type MenuBackground, menuSurfaces } from "./menuSurface";

// ─── Public types ─────────────────────────────────────────────────────────────

export interface MshDropdownItem {
  key?: string;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  iconSize?: number;
  desktopIconSize?: number;
  mobileIconSize?: number;
  iconNaturalWidth?: boolean;
  onClick?: (close: () => void) => void;
  onContextMenu?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  href?: string;
  variant?: "default" | "destructive";
  badge?: React.ReactNode;
  disabled?: boolean;
  /** Why a disabled item can't be used. Shows a warning sign that says so on hover. */
  warning?: string;
  active?: boolean;
  checked?: boolean;
  keepOpen?: boolean;
  separator?: boolean;
  noClickEffect?: boolean;
  render?: (close: () => void) => React.ReactNode;
  submenu?: SmartDropdownSubmenu;
}

export type SmartDropdownBackground = MenuBackground | "shiny" | "black";

export interface MshDropdownProps {
  trigger: React.ReactNode | ((isOpen: boolean) => React.ReactNode);
  items: MshDropdownItem[];
  forceDropdown?: boolean;
  onTriggerClick?: () => void;
  placement?: "auto" | "right";
  maxHeight?: number;
  id?: string;
  mobileItems?: MshDropdownItem[];
  mobileSeparators?: boolean;
  title?: string;
  mobileHeader?: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: "start" | "end" | "center";
  showCancel?: boolean;
  showClose?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Blurry by default. Use "solid" for an opaque surface. */
  background?: SmartDropdownBackground;
  header?: React.ReactNode | ((close: () => void) => React.ReactNode);
  footer?: React.ReactNode | ((close: () => void) => React.ReactNode);
  iconPosition?: "start" | "end";
  onOpenChange?: (isOpen: boolean) => void;
  open?: boolean;
  closeOnScroll?: boolean;
  itemClassName?: string;
  desktopPanelClassName?: string;
  mobileRenderItemClassName?: string;
  triggerClassName?: string;
}

export interface SmartDropdownSubmenu
  extends Omit<
    MshDropdownProps,
    "trigger" | "align" | "triggerClassName" | "closeOnScroll" | "forceDropdown"
  > {
  openOn?: "hover" | "click";
  /** Longer labels are cut. The menu then also shrinks to stay at the end side while it can. */
  maxWidth?: number;
}

const dropdownSurfaces = {
  ...menuSurfaces,
  shiny: {
    background: "bg-[var(--shiny)]",
    border: "border-[var(--secondary-hover)]",
    blur: "",
  },
  black: {
    background: "bg-[var(--black)]",
    border: "border-[var(--border)]",
    blur: "",
  },
};

/** The row stays hoverable, so the reason can be read. A disabled button would ignore the mouse. */
function explain(warning: string | undefined, key: React.Key, row: React.ReactElement) {
  if (!warning) return row;
  return (
    <MshTooltip
      key={key}
      label={warning}
      multiline
      touchable
      side="top"
      align="end"
      className="!flex w-full"
    >
      {row}
    </MshTooltip>
  );
}

/** A label that was cut can still be read by hovering it. */
function showFullLabel({ currentTarget }: React.PointerEvent<HTMLElement>) {
  const cut = currentTarget.scrollWidth > currentTarget.clientWidth;
  currentTarget.title = cut ? (currentTarget.textContent ?? "") : "";
}

function WarningSign() {
  return (
    <WarningIcon
      aria-hidden="true"
      width={18}
      height={18}
      className="shrink-0 text-[var(--warning)]"
    />
  );
}

function separatorClass(background: SmartDropdownBackground): string {
  return background === "solid" ? "border-[var(--border)]" : "border-[var(--secondary-hover)]";
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
  maxWidth?: number;
  transformOrigin: string;
}

function calcSideCoords(trigger: HTMLElement, menu: HTMLElement): MenuCoords {
  const tr = trigger.getBoundingClientRect();
  const mw = menu.offsetWidth || 172;
  const mh = menu.offsetHeight || 200;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const GAP = 8;
  const EDGE = 12;

  const spaceRight = vw - tr.right - GAP - EDGE;
  const spaceLeft = tr.left - GAP - EDGE;
  const openRight = spaceRight >= mw || spaceRight >= spaceLeft;
  const left = openRight ? tr.right + GAP : Math.max(EDGE, tr.left - GAP - mw);

  const top = Math.max(EDGE, Math.min(tr.top, vh - mh - EDGE));

  return {
    top,
    left,
    maxHeight: vh - EDGE * 2,
    transformOrigin: `top ${openRight ? "left" : "right"}`,
  };
}

function calcCoords(
  trigger: HTMLElement,
  menu: HTMLElement,
  align: "start" | "end" | "center",
  placement: "auto" | "right" = "auto",
): MenuCoords {
  if (placement === "right") return calcSideCoords(trigger, menu);
  const tr = trigger.getBoundingClientRect();
  const mw = menu.offsetWidth || 172;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const GAP = 8;
  const EDGE = 20;
  const safeArea = getIphoneSafeAreaInsets();

  const belowSpace = vh - tr.bottom - GAP - EDGE;
  const aboveSpace = tr.top - GAP - EDGE - safeArea.top;

  const openBelow = belowSpace >= aboveSpace;

  const maxHeight = Math.max(80, openBelow ? belowSpace : aboveSpace);

  let top: number | undefined;
  let bottom: number | undefined;
  if (openBelow) {
    top = tr.bottom + GAP;
  } else {
    bottom = vh - tr.top + GAP;
  }

  const isRTL = document.documentElement.dir === "rtl";
  let preferredLeft: number;
  if (align === "end") {
    preferredLeft = isRTL ? tr.left : tr.right - mw;
  } else if (align === "center") {
    preferredLeft = tr.left + tr.width / 2 - mw / 2;
  } else {
    preferredLeft = isRTL ? tr.right - mw : tr.left;
  }
  const left = Math.max(
    EDGE + safeArea.left,
    Math.min(preferredLeft, vw - mw - EDGE - safeArea.right),
  );

  const verticalOrigin = openBelow ? "top" : "bottom";
  const horizontalOrigin = left + mw / 2 < tr.left + tr.width / 2 ? "left" : "right";

  return {
    top,
    bottom,
    left,
    maxHeight,
    transformOrigin: `${verticalOrigin} ${horizontalOrigin}`,
  };
}

// ─── Desktop panel ────────────────────────────────────────────────────────────

interface DesktopPanelProps {
  placement?: "auto" | "right";
  maxHeight?: number;
  maxWidth?: number;
  isOpen: boolean;
  items: MshDropdownItem[];
  align: "start" | "end" | "center";
  triggerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  background: SmartDropdownBackground;
  header?: React.ReactNode | ((close: () => void) => React.ReactNode);
  footer?: React.ReactNode | ((close: () => void) => React.ReactNode);
  iconPosition: "start" | "end";
  itemClassName?: string;
  desktopPanelClassName?: string;
  closeOnScroll: boolean;
  treeId: string;
  path: string;
  parentPanelRef?: React.RefObject<HTMLDivElement | null>;
  externalPanelRef?: React.RefObject<HTMLDivElement | null>;
  panelId?: string;
  onDismiss?: () => void;
  focusOnOpen?: boolean;
}

function DesktopPanel({
  placement = "auto",
  maxHeight,
  maxWidth,
  isOpen,
  items,
  align,
  triggerRef,
  onClose,
  searchable,
  searchPlaceholder,
  background,
  header,
  footer,
  iconPosition,
  itemClassName,
  desktopPanelClassName,
  closeOnScroll,
  treeId,
  path,
  parentPanelRef,
  externalPanelRef,
  panelId,
  onDismiss,
  focusOnOpen = true,
}: DesktopPanelProps) {
  const { t, i18n } = useTranslation();
  const internalMenuRef = useRef<HTMLDivElement>(null);
  const menuRef = externalPanelRef ?? internalMenuRef;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const submenuAnchorRef = useRef<HTMLElement>(null);
  const submenuAnchorKeyRef = useRef<string | number | null>(null);
  const submenuPanelRef = useRef<HTMLDivElement>(null);
  const [openSubmenuIndex, setOpenSubmenuIndex] = useState<number | null>(null);
  const [focusSubmenu, setFocusSubmenu] = useState(false);
  const [coords, setCoords] = useState<MenuCoords>({
    left: 0,
    maxHeight: 400,
    transformOrigin: "top left",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [isVisible, setIsVisible] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useDropdownScrollLock(isOpen && !parentPanelRef, treeId);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const close = useCallback(() => {
    (onDismiss ?? onClose)();
    const trigger = triggerRef.current;
    const focusable = trigger?.matches("button, a, [tabindex]")
      ? trigger
      : trigger?.querySelector<HTMLElement>("button, a, [tabindex]");
    focusable?.focus();
  }, [onClose, onDismiss, triggerRef]);

  const {
    displayedItems,
    activeIndex,
    firstIndex,
    menuId,
    getItemId,
    setFocusedIndex,
    handleKeyDown,
  } = useMshDropdownNavigation({
    isOpen,
    items,
    searchable,
    searchQuery,
    panelRef: menuRef,
    searchInputRef,
    onClose,
  });
  const submenuCandidate = openSubmenuIndex === null ? undefined : displayedItems[openSubmenuIndex];
  const openSubmenuItem =
    submenuCandidate && (submenuCandidate.key ?? openSubmenuIndex) === submenuAnchorKeyRef.current
      ? submenuCandidate
      : undefined;
  const submenu = openSubmenuItem?.submenu;
  const submenuPath = `${path}/${openSubmenuIndex}`;
  const dismissSubmenu = useCallback(() => setOpenSubmenuIndex(null), []);
  const openSubmenu = useCallback(
    (index: number, focus: boolean) => {
      const item = displayedItems[index];
      if (!item?.submenu || item.disabled || item.separator || item.render) return;
      const anchor = menuRef.current?.querySelector<HTMLElement>(
        `[data-smart-dropdown-item="${index}"]`,
      );
      if (!anchor) return;
      submenuAnchorRef.current = anchor;
      submenuAnchorKeyRef.current = item.key ?? index;
      setFocusedIndex(index);
      setFocusSubmenu(focus);
      setOpenSubmenuIndex(index);
    },
    [displayedItems, menuRef, setFocusedIndex],
  );
  const { onItemPointerEnter, cancelPointerIntent } = useSubmenuPointerIntent({
    isOpen,
    items: displayedItems,
    openIndex: openSubmenuIndex,
    panelRef: menuRef,
    anchorRef: submenuAnchorRef,
    submenuRef: submenuPanelRef,
    treeId,
    submenuPath,
    onOpen: openSubmenu,
    onDismiss: dismissSubmenu,
  });
  useEffect(() => {
    setOpenSubmenuIndex(null);
    cancelPointerIntent();
  }, [isOpen, searchQuery, cancelPointerIntent]);
  useEffect(() => {
    if (openSubmenuIndex !== null && (!submenu || openSubmenuItem?.disabled)) dismissSubmenu();
  }, [openSubmenuIndex, submenu, openSubmenuItem?.disabled, dismissSubmenu]);
  const submenuChangeRef = useRef(submenu?.onOpenChange);
  submenuChangeRef.current = submenu?.onOpenChange;
  useEffect(() => {
    if (!isOpen || openSubmenuIndex === null) return;
    const onChange = submenuChangeRef.current;
    onChange?.(true);
    return () => onChange?.(false);
  }, [isOpen, openSubmenuIndex]);

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !menuRef.current?.contains(event.target as Node) ||
      event.nativeEvent.isComposing
    )
      return;
    const target = event.target as HTMLElement;
    const isSearchInput = event.target === searchInputRef.current;
    const isInput = Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
    const isRTL = document.documentElement.dir === "rtl";
    if (
      event.key === "Escape" ||
      (searchable &&
        parentPanelRef &&
        !isInput &&
        event.key === (isRTL ? "ArrowRight" : "ArrowLeft"))
    ) {
      event.preventDefault();
      event.stopPropagation();
      cancelPointerIntent();
      close();
      return;
    }
    if (
      (!isSearchInput && isInput) ||
      (!isSearchInput &&
        !target.closest("[data-smart-dropdown-item]") &&
        target !== menuRef.current)
    )
      return;
    if (
      searchable &&
      !isSearchInput &&
      event.key === (isRTL ? "ArrowLeft" : "ArrowRight") &&
      displayedItems[activeIndex]?.submenu
    ) {
      event.preventDefault();
      event.stopPropagation();
      cancelPointerIntent();
      openSubmenu(activeIndex, true);
      return;
    }
    if (
      searchable &&
      (["ArrowUp", "ArrowDown"].includes(event.key) ||
        (!isSearchInput && ["Home", "End"].includes(event.key)))
    ) {
      cancelPointerIntent();
      dismissSubmenu();
    }
    handleKeyDown(event);
  };
  const resolvedSearchPlaceholder =
    searchPlaceholder ?? (i18n.language === "ar" ? t("common.search") : "Search…");

  const updateLayout = useCallback(() => {
    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!trigger || !menu) return;

    menu.style.setProperty(
      "--smart-dropdown-item-gap",
      window.getComputedStyle(menu).paddingBlockStart,
    );
    setCoords(
      parentPanelRef?.current
        ? calcSubmenuCoords(
            trigger,
            parentPanelRef.current,
            menu,
            getIphoneSafeAreaInsets(),
            maxWidth,
          )
        : calcCoords(trigger, menu, align, placement),
    );
  }, [align, placement, triggerRef, parentPanelRef, menuRef, maxWidth]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setIsVisible(false);
      setSearchQuery("");
      return;
    }
    if (!triggerRef.current || !menuRef.current) return;
    updateLayout();
    if (focusOnOpen) {
      if (searchable) searchInputRef.current?.focus({ preventScroll: true });
      else if (parentPanelRef) {
        (
          menuRef.current.querySelector<HTMLElement>("[data-smart-dropdown-item]") ??
          menuRef.current
        ).focus({ preventScroll: true });
      } else menuRef.current.focus({ preventScroll: true });
    }
    const raf = requestAnimationFrame(() => {
      setIsVisible(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [
    isOpen,
    isMounted,
    desktopPanelClassName,
    triggerRef,
    searchable,
    updateLayout,
    focusOnOpen,
    parentPanelRef,
    menuRef,
  ]);

  useLayoutEffect(() => {
    if (!isOpen || !parentPanelRef || !menuRef.current) return;
    const observer = new ResizeObserver(updateLayout);
    observer.observe(menuRef.current);
    return () => observer.disconnect();
  }, [isOpen, isMounted, parentPanelRef, menuRef, updateLayout]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, [isOpen, updateLayout]);

  useEffect(() => {
    if (!isOpen || parentPanelRef) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || isInDropdownBranch(e.target, treeId)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [isOpen, onClose, triggerRef, parentPanelRef, treeId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (!parentPanelRef && e.key === "Escape" && !e.isComposing) {
        e.preventDefault();
        close();
      }
    };
    const onScroll = (e: Event) => {
      if (parentPanelRef?.current?.contains(e.target as Node)) {
        onDismiss?.();
        return;
      }
      if (isInDropdownBranch(e.target, treeId)) return;
      if (!parentPanelRef) onClose();
    };
    document.addEventListener("keydown", onKey);
    if (closeOnScroll || parentPanelRef) window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (closeOnScroll || parentPanelRef) window.removeEventListener("scroll", onScroll, true);
    };
  }, [isOpen, close, closeOnScroll, onClose, onDismiss, parentPanelRef, treeId]);

  if (!isMounted || typeof document === "undefined") return null;
  const surface = dropdownSurfaces[background];
  return (
    <>
      {createPortal(
        <div
          ref={menuRef}
          id={panelId ?? menuId}
          role="menu"
          aria-label="Actions"
          aria-labelledby={parentPanelRef ? triggerRef.current?.id : undefined}
          tabIndex={-1}
          data-smart-dropdown-panel=""
          data-smart-dropdown-tree={treeId}
          data-smart-dropdown-path={path}
          {...(!isOpen ? { inert: true as unknown as boolean } : {})}
          onKeyDown={handlePanelKeyDown}
          style={{
            position: "fixed",
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            maxHeight:
              maxHeight === undefined ? coords.maxHeight : Math.min(coords.maxHeight, maxHeight),
            transformOrigin: coords.transformOrigin,
            ...(parentPanelRef
              ? {
                  maxWidth:
                    coords.maxWidth ?? "calc(100vw - 40px - var(--sal, 0px) - var(--sar, 0px))",
                }
              : {}),
          }}
          className={[
            "z-[10001] min-w-[172px] flex flex-col overflow-hidden",
            surface.background,
            "border",
            surface.border,
            surface.blur,
            "rounded-[16px] p-[4px] shadow-lg",
            "transition-[opacity,transform] duration-150 ease-out",
            isOpen && isVisible ? "opacity-100 scale-100" : "opacity-0 scale-[0.97]",
            isOpen ? "pointer-events-auto" : "pointer-events-none",
            desktopPanelClassName ?? "",
          ].join(" ")}
        >
          {header && (
            <div className="shrink-0">
              {typeof header === "function" ? header(onClose) : header}
            </div>
          )}

          {searchable && (
            <div className="shrink-0 pb-[var(--smart-dropdown-item-gap,4px)]">
              <div className="flex items-center gap-[8px] h-[36px] px-[8px] bg-[var(--focus)] border-[3px] border-[var(--secondary-hover)] rounded-[12px]">
                <SearchIcon color="var(--black)" width={20} height={20} />
                <input
                  ref={searchInputRef}
                  type="text"
                  role="searchbox"
                  aria-label={resolvedSearchPlaceholder}
                  aria-controls={panelId ?? menuId}
                  aria-activedescendant={activeIndex >= 0 ? getItemId(activeIndex) : undefined}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(event) => {
                    handlePanelKeyDown(event);
                    event.stopPropagation();
                  }}
                  placeholder={resolvedSearchPlaceholder}
                  className="flex-1 min-w-0 bg-transparent text-[16px] font-[500] text-[var(--black)] placeholder:text-[var(--gray)] focus:placeholder:opacity-0 outline-none focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Scrollable items area */}
          <DropdownScrollArea
            open={isOpen}
            contentClassName="flex flex-col gap-[var(--smart-dropdown-item-gap,4px)]"
          >
            {searchable && searchQuery && displayedItems.length === 0 && (
              <div className="flex items-center justify-center py-[20px] text-[13px] font-[500] text-[var(--gray)]">
                {t("common.noResults", "No Results Found")}
              </div>
            )}
            {displayedItems.map((item, i) => {
              if (item.separator) {
                return (
                  <div
                    key={item.key ?? i}
                    className={`shrink-0 border-t ${separatorClass(background)} my-[2px] mx-[4px]`}
                  />
                );
              }

              if (item.render) {
                return <React.Fragment key={item.key ?? i}>{item.render(onClose)}</React.Fragment>;
              }

              const isDestructive = item.variant === "destructive";
              const isActive = item.active && !isDestructive;
              const Control = item.href && !item.disabled && !item.submenu ? "a" : "button";

              const iconNode = item.icon && (
                <span
                  style={{
                    ...(item.iconNaturalWidth
                      ? {}
                      : { width: item.desktopIconSize ?? item.iconSize ?? 18 }),
                    height: item.desktopIconSize ?? item.iconSize ?? 18,
                  }}
                  className={[
                    "shrink-0 flex items-center justify-center",
                    isDestructive
                      ? "text-[var(--error-text)]"
                      : isActive
                        ? "text-[var(--primary)]"
                        : "text-[var(--gray)]",
                  ].join(" ")}
                >
                  {item.iconNaturalWidth || !React.isValidElement(item.icon)
                    ? item.icon
                    : React.cloneElement(
                        item.icon as React.ReactElement<{
                          width?: number;
                          height?: number;
                        }>,
                        {
                          width: item.desktopIconSize ?? item.iconSize ?? 18,
                          height: item.desktopIconSize ?? item.iconSize ?? 18,
                        },
                      )}
                </span>
              );
              const labelNode = (
                <span
                  onPointerEnter={showFullLabel}
                  className={`flex-1 truncate ${item.warning ? "opacity-40" : ""}`}
                >
                  {item.label}
                </span>
              );
              const badgeNode = item.badge && (
                <span className="shrink-0 text-[var(--gray)]">{item.badge}</span>
              );

              return explain(
                item.warning,
                item.key ?? i,
                <Control
                  key={item.key ?? i}
                  id={getItemId(i)}
                  data-smart-dropdown-item={item.disabled ? undefined : i}
                  role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                  aria-checked={item.checked}
                  aria-haspopup={item.submenu ? "menu" : undefined}
                  aria-expanded={item.submenu ? openSubmenuIndex === i : undefined}
                  aria-controls={
                    item.submenu && openSubmenuIndex === i ? `${getItemId(i)}-submenu` : undefined
                  }
                  href={Control === "a" ? item.href : undefined}
                  type={Control === "button" ? "button" : undefined}
                  disabled={Control === "button" ? item.disabled && !item.warning : undefined}
                  aria-disabled={item.warning ? true : undefined}
                  tabIndex={
                    isOpen &&
                    !item.disabled &&
                    (!searchable || i === (activeIndex >= 0 ? activeIndex : firstIndex))
                      ? 0
                      : -1
                  }
                  onContextMenu={(event: React.MouseEvent<HTMLElement>) => {
                    if (event.currentTarget instanceof HTMLButtonElement)
                      item.onContextMenu?.(event as React.MouseEvent<HTMLButtonElement>);
                  }}
                  onPointerEnter={onItemPointerEnter}
                  onFocus={() => {
                    setFocusedIndex(i);
                    if (openSubmenuIndex !== null && openSubmenuIndex !== i) dismissSubmenu();
                  }}
                  onClick={(event: React.MouseEvent<HTMLElement>) => {
                    if (item.disabled) return;
                    if (item.submenu) {
                      event.preventDefault();
                      event.stopPropagation();
                      cancelPointerIntent();
                      if (openSubmenuIndex === i && item.submenu.openOn === "click")
                        dismissSubmenu();
                      else openSubmenu(i, event.detail === 0);
                      return;
                    }
                    if (
                      item.href &&
                      (event.button !== 0 ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.altKey)
                    )
                      return;
                    if (item.href && item.onClick) event.preventDefault();
                    if (item.disabled) return;
                    item.onClick?.(onClose);
                    if (!item.keepOpen) onClose();
                  }}
                  className={[
                    "shrink-0 w-full h-[34px] flex items-center gap-[8px] rounded-[12px] px-[8px]",
                    "text-[15px] font-[500] text-start outline-none focus:outline-none focus-visible:outline-none",
                    "transition-colors duration-100",
                    item.disabled
                      ? `cursor-not-allowed ${item.warning ? "" : "opacity-40"}`
                      : isDestructive
                        ? "cursor-pointer hover:bg-[var(--error-background)]"
                        : isActive
                          ? "cursor-pointer hover:bg-[var(--secondary-hover)]"
                          : "cursor-pointer hover:bg-[var(--focus)]",
                    isActive ? "bg-[var(--secondary-hover)]" : "",
                    // Stays lit while its submenu is open, wherever the pointer is.
                    submenu && openSubmenuIndex === i && !isActive ? "bg-[var(--focus)]" : "",
                    searchable && isOpen && i === activeIndex && !isActive
                      ? "!bg-[var(--focus)]"
                      : "",
                    isDestructive
                      ? "text-[var(--error-text)]"
                      : isActive
                        ? "text-[var(--primary)]"
                        : "text-[var(--black)]",
                    item.noClickEffect ? "no-click-effect" : "",
                    itemClassName ?? "",
                  ].join(" ")}
                >
                  {iconPosition === "end" ? (
                    <>
                      {labelNode}
                      {badgeNode}
                      {iconNode}
                    </>
                  ) : (
                    <>
                      {iconNode}
                      {labelNode}
                      {badgeNode}
                    </>
                  )}
                  {item.warning && <WarningSign />}
                  {item.submenu && (
                    <BottomIcon
                      aria-hidden="true"
                      width={18}
                      height={18}
                      className="shrink-0 -rotate-90 rtl:rotate-90"
                    />
                  )}
                </Control>,
              );
            })}
          </DropdownScrollArea>

          {footer && (
            <div className="shrink-0">
              {typeof footer === "function" ? footer(onClose) : footer}
            </div>
          )}
        </div>,
        document.fullscreenElement ?? document.body,
      )}
      {isOpen && submenu && openSubmenuIndex !== null && !openSubmenuItem?.disabled && (
        <DesktopPanel
          key={submenuPath}
          isOpen
          items={submenu.items}
          align="start"
          triggerRef={submenuAnchorRef}
          parentPanelRef={menuRef}
          externalPanelRef={submenuPanelRef}
          panelId={`${getItemId(openSubmenuIndex)}-submenu`}
          treeId={treeId}
          path={submenuPath}
          onClose={onClose}
          onDismiss={dismissSubmenu}
          focusOnOpen={focusSubmenu}
          maxHeight={submenu.maxHeight}
          maxWidth={submenu.maxWidth}
          searchable={submenu.searchable}
          searchPlaceholder={submenu.searchPlaceholder}
          background={submenu.background ?? background}
          header={submenu.header}
          footer={submenu.footer}
          iconPosition={submenu.iconPosition ?? iconPosition}
          itemClassName={submenu.itemClassName ?? itemClassName}
          desktopPanelClassName={submenu.desktopPanelClassName}
          closeOnScroll={closeOnScroll}
        />
      )}
    </>
  );
}

// ─── Mobile bottom sheet ──────────────────────────────────────────────────────

interface MobileSheetProps {
  isOpen: boolean;
  items: MshDropdownItem[];
  mobileSeparators?: boolean;
  title?: string;
  mobileHeader?: React.ReactNode | ((close: () => void) => React.ReactNode);
  onClose: () => void;
  showCancel?: boolean;
  showClose?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  background: SmartDropdownBackground;
  itemClassName?: string;
  mobileRenderItemClassName?: string;
}

function MobileSheet({
  isOpen,
  items,
  mobileSeparators = true,
  title,
  mobileHeader,
  onClose,
  showCancel = false,
  showClose = false,
  searchable,
  searchPlaceholder,
  background,
  itemClassName,
  mobileRenderItemClassName,
}: MobileSheetProps) {
  const { t, i18n } = useTranslation();
  const {
    currentItems,
    currentConfig,
    currentTitle,
    searchQuery,
    setSearchQuery,
    depth,
    pathKey,
    focusRequestRef,
    openSubmenu,
    back,
  } = useMobileDropdownSubmenus(items, title, isOpen);
  const levelSearchable = currentConfig ? currentConfig.searchable : searchable;
  const levelSearchPlaceholder = currentConfig
    ? currentConfig.searchPlaceholder
    : searchPlaceholder;
  const levelMobileHeader = currentConfig ? currentConfig.mobileHeader : mobileHeader;
  const levelBackground = currentConfig?.background ?? background;
  const surface = dropdownSurfaces[levelBackground];
  const levelShowClose = currentConfig?.showClose ?? showClose;
  const levelShowCancel = currentConfig?.showCancel ?? showCancel;
  const levelMobileSeparators = currentConfig?.mobileSeparators ?? mobileSeparators;
  const levelItemClassName = currentConfig?.itemClassName ?? itemClassName;
  const levelRenderItemClassName =
    currentConfig?.mobileRenderItemClassName ?? mobileRenderItemClassName;
  const sheetRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const {
    displayedItems,
    activeIndex,
    firstIndex,
    menuId,
    getItemId,
    setFocusedIndex,
    handleKeyDown,
  } = useMshDropdownNavigation({
    isOpen,
    items: currentItems,
    searchable: levelSearchable,
    searchQuery,
    panelRef: sheetRef,
    searchInputRef,
    onClose,
  });
  const resolvedSearchPlaceholder =
    levelSearchPlaceholder ?? (i18n.language === "ar" ? t("common.search") : "Search…");

  useLayoutEffect(() => {
    const request = focusRequestRef.current;
    if (!isOpen || !request || !sheetRef.current) return;
    focusRequestRef.current = null;
    const index = request.index === "first" ? firstIndex : request.index;
    setFocusedIndex(index);
    const target = request.search
      ? searchInputRef.current
      : sheetRef.current.querySelector<HTMLElement>(`[data-smart-dropdown-item="${index}"]`);
    (target ?? sheetRef.current).focus({ preventScroll: true });
  }, [isOpen, pathKey, searchQuery, focusRequestRef, firstIndex, setFocusedIndex]);

  const handleSheetKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.nativeEvent.isComposing
    )
      return;
    const target = event.target as HTMLElement;
    const isInput = Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
    const isRTL = document.documentElement.dir === "rtl";
    if (
      depth > 0 &&
      (event.key === "Escape" ||
        (levelSearchable && !isInput && event.key === (isRTL ? "ArrowRight" : "ArrowLeft")))
    ) {
      event.preventDefault();
      event.stopPropagation();
      back();
      return;
    }
    if (
      (isInput && target !== searchInputRef.current) ||
      (!isInput && !target.closest("[data-smart-dropdown-item]") && target !== sheetRef.current)
    )
      return;
    const item = displayedItems[activeIndex];
    if (
      levelSearchable &&
      !isInput &&
      event.key === (isRTL ? "ArrowLeft" : "ArrowRight") &&
      item?.submenu
    ) {
      event.preventDefault();
      event.stopPropagation();
      openSubmenu(item, activeIndex, true);
      return;
    }
    handleKeyDown(event);
  };

  useLayoutEffect(() => {
    if (!isOpen || !sheetRef.current) return;
    sheetRef.current.tabIndex = -1;
    sheetRef.current.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <MshSheet
      isOpen={isOpen}
      onClose={onClose}
      dialogRef={sheetRef}
      portalProps={{
        "data-smart-dropdown-panel": "",
        onKeyDown: handleSheetKeyDown,
      }}
      shellClassName={`inset-x-[140px] max-[750px]:inset-x-[100px] max-[580px]:inset-x-[50px] max-[490px]:inset-x-[20px] max-[430px]:inset-x-0 rounded-t-[30px] max-h-[calc(100dvh-20px-var(--sat))] border ${surface.border} ${surface.blur}`}
      backgroundClassName={surface.background}
      handleClassName="w-[40px] h-[4px] bg-[var(--border)]"
      backdropClassName="bg-black"
      backdropMaxOpacity={0.45}
      header={
        <>
          {/* Header */}
          <header className="w-full min-h-[50px] flex items-center justify-between gap-[12px] shrink-0 px-[20px] pt-[4px]">
            {depth > 0 && (
              <button
                type="button"
                onClick={back}
                aria-label={t("common.back")}
                className="shrink-0 rounded-[12px] p-[6px] text-[var(--black)] hover:bg-[var(--focus)] transition-colors duration-100"
              >
                <ArrowIcon aria-hidden="true" width={24} height={24} className="rtl:rotate-180" />
              </button>
            )}
            {levelMobileHeader ? (
              <div className="min-w-0 flex-1">
                {typeof levelMobileHeader === "function"
                  ? levelMobileHeader(onClose)
                  : levelMobileHeader}
              </div>
            ) : (
              <h2 className="text-[20px] font-[500] text-[var(--primary)]">{currentTitle}</h2>
            )}
            {levelShowClose && (
              <button
                onClick={onClose}
                className="shrink-0 text-[var(--gray)] transition-opacity hover:opacity-60"
              >
                <CloseIcon color="var(--black)" width={26} height={26} />
              </button>
            )}
          </header>

          {/* Search input */}
          {levelSearchable && (
            <div className="px-[16px]">
              <div className="flex items-center gap-[12px] h-[44px] pl-[12px] rtl:pl-0 rtl:pr-[12px] bg-[var(--hover)] border border-[var(--border)] rounded-[14px]">
                <SearchIcon color="var(--gray)" width={24} height={24} />
                <input
                  ref={searchInputRef}
                  type="text"
                  role="searchbox"
                  aria-label={resolvedSearchPlaceholder}
                  aria-controls={menuId}
                  aria-activedescendant={activeIndex >= 0 ? getItemId(activeIndex) : undefined}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={resolvedSearchPlaceholder}
                  className="flex-1 min-w-0 h-full bg-transparent text-[18px] font-[500] text-[var(--black)] rounded-[14px] placeholder:text-[var(--gray)] focus:placeholder:opacity-0 outline-none focus:outline-none"
                />
              </div>
            </div>
          )}
        </>
      }
      bodyClassName="flex flex-col"
      contentScrollable={false}
      footer={
        levelShowCancel && (
          <div
            className="mt-[8px] px-[20px] pt-[4px]"
            style={{
              paddingBottom: "max(12px, env(safe-area-inset-bottom, 12px))",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] w-full flex items-center justify-center bg-[var(--hover)] border border-[var(--focus)] rounded-[15px] text-[18px] font-[500] text-[var(--gray)] hover:bg-[var(--focus)] transition-colors duration-100 active:scale-[0.98] outline-none"
            >
              {i18n.language === "ar" ? t("common.cancel") : "Cancel"}
            </button>
          </div>
        )
      }
    >
      <DropdownScrollArea
        open={isOpen}
        viewportClassName={`px-[4px] pt-[4px]${!levelShowCancel ? " pb-[40px]" : ""}`}
      >
        {/* Action rows */}
        <div
          id={menuId}
          role="menu"
          aria-label={currentTitle}
          className={`flex flex-col ${levelSearchable ? "gap-[4px]" : ""}`}
        >
          {levelSearchable && searchQuery && displayedItems.length === 0 && (
            <div className="flex items-center justify-center py-[20px] text-[15px] font-[500] text-[var(--gray)]">
              {t("common.noResults", "No Results Found")}
            </div>
          )}
          {displayedItems.map((item, i) => {
            if (item.separator) {
              return (
                <div
                  key={item.key ?? i}
                  className={`mx-[20px] border-t ${separatorClass(levelBackground)} ${levelSearchable ? "my-[2px]" : "my-[6px]"}`}
                />
              );
            }

            if (item.render) {
              return (
                <div key={item.key ?? i} className={`px-[12px] ${levelRenderItemClassName ?? ""}`}>
                  {item.render(onClose)}
                </div>
              );
            }

            const isDestructive = item.variant === "destructive";
            const isActive = item.active && !isDestructive;
            const Control = item.href && !item.disabled && !item.submenu ? "a" : "button";
            const prevItem = i > 0 ? displayedItems[i - 1] : null;
            const showAutoSep =
              levelMobileSeparators && i > 0 && !prevItem?.separator && !prevItem?.render;

            return (
              <React.Fragment key={item.key ?? i}>
                {showAutoSep && (
                  <div
                    className={`mx-[26px] ${separatorClass(levelBackground)} ${
                      levelSearchable
                        ? "relative -my-[2px] h-0 after:absolute after:inset-x-0 after:top-0 after:border-t after:[border-color:inherit]"
                        : "my-[4px] border-t"
                    }`}
                  />
                )}
                {explain(
                  item.warning,
                  "row",
                  <Control
                    id={getItemId(i)}
                    data-smart-dropdown-item={item.disabled ? undefined : i}
                    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                    aria-checked={item.checked}
                    aria-pressed={item.checked}
                    aria-haspopup={item.submenu ? "menu" : undefined}
                    aria-expanded={item.submenu ? false : undefined}
                    href={Control === "a" ? item.href : undefined}
                    type={Control === "button" ? "button" : undefined}
                    disabled={Control === "button" ? item.disabled && !item.warning : undefined}
                    aria-disabled={item.warning ? true : undefined}
                    tabIndex={
                      isOpen &&
                      !item.disabled &&
                      (!levelSearchable || i === (activeIndex >= 0 ? activeIndex : firstIndex))
                        ? 0
                        : -1
                    }
                    onContextMenu={(event: React.MouseEvent<HTMLElement>) => {
                      if (event.currentTarget instanceof HTMLButtonElement)
                        item.onContextMenu?.(event as React.MouseEvent<HTMLButtonElement>);
                    }}
                    onFocus={() => setFocusedIndex(i)}
                    onClick={(event: React.MouseEvent<HTMLElement>) => {
                      if (item.disabled) return;
                      if (item.submenu) {
                        event.preventDefault();
                        event.stopPropagation();
                        openSubmenu(item, i, event.detail === 0);
                        return;
                      }
                      if (
                        item.href &&
                        (event.button !== 0 ||
                          event.ctrlKey ||
                          event.metaKey ||
                          event.shiftKey ||
                          event.altKey)
                      )
                        return;
                      if (item.href && item.onClick) event.preventDefault();
                      if (item.disabled) return;
                      item.onClick?.(onClose);
                      if (!item.keepOpen) onClose();
                    }}
                    className={[
                      "min-h-[48px] w-full flex items-center gap-[12px] px-[16px] rounded-[18px]",
                      "text-[15px] font-[500] text-start outline-none",
                      "transition-all duration-100 active:scale-[0.98]",
                      item.disabled
                        ? `cursor-not-allowed ${item.warning ? "" : "opacity-40"}`
                        : isDestructive
                          ? "hover:bg-[var(--error-background)] active:bg-[var(--error-background)]"
                          : isActive
                            ? "hover:bg-[var(--secondary-hover)] active:bg-[var(--secondary-hover)]"
                            : "hover:bg-[var(--focus)] active:bg-[var(--secondary-focus)]",
                      isActive ? "bg-[var(--secondary-hover)]" : "",
                      levelSearchable && isOpen && i === activeIndex && !isActive
                        ? "!bg-[var(--focus)]"
                        : "",
                      isDestructive
                        ? "text-[var(--bad)]"
                        : isActive
                          ? "text-[var(--primary)]"
                          : "text-[var(--black)]",
                      item.noClickEffect ? "no-click-effect" : "",
                      levelItemClassName ?? "",
                    ].join(" ")}
                  >
                    {item.icon && (
                      <span
                        style={{
                          ...(item.iconNaturalWidth
                            ? {}
                            : {
                                width: item.mobileIconSize ?? item.iconSize ?? 24,
                              }),
                          height: item.mobileIconSize ?? item.iconSize ?? 24,
                        }}
                        className={[
                          "shrink-0 flex items-center justify-center",
                          isDestructive
                            ? "text-[var(--bad)]"
                            : isActive
                              ? "text-[var(--primary)]"
                              : "text-[var(--gray)]",
                        ].join(" ")}
                      >
                        {item.icon}
                      </span>
                    )}
                    <span className={`flex-1 min-w-0 truncate ${item.warning ? "opacity-40" : ""}`}>
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="shrink-0 text-[var(--gray)] text-[14px]">{item.badge}</span>
                    )}
                    {item.warning && <WarningSign />}
                    {item.submenu && (
                      <BottomIcon
                        aria-hidden="true"
                        width={18}
                        height={18}
                        className="shrink-0 -rotate-90 rtl:rotate-90"
                      />
                    )}
                  </Control>,
                )}
              </React.Fragment>
            );
          })}
        </div>
      </DropdownScrollArea>
    </MshSheet>
  );
}

// ─── MshDropdown ────────────────────────────────────────────────────────────

export function MshDropdown({
  trigger,
  items,
  forceDropdown = false,
  mobileItems,
  mobileSeparators,
  title,
  mobileHeader,
  align = "start",
  showCancel = false,
  showClose = false,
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
  desktopPanelClassName,
  mobileRenderItemClassName,
  triggerClassName,
  onTriggerClick,
  placement = "auto",
  maxHeight,
  id,
}: MshDropdownProps) {
  const treeId = useId();
  const triggerRef = useRef<HTMLDivElement>(null);
  const [localOpen, setIsOpen] = useState(false);
  const isOpen = controlledOpen ?? localOpen;
  const present = useExitPresence(isOpen);
  useEffect(() => {
    // A temporary controlled menu must not reopen from old local state.
    if (controlledOpen !== undefined) setIsOpen(false);
  }, [controlledOpen]);
  const [isMobile, setIsMobile] = useState(false);

  useLayoutEffect(() => {
    if (isOpen) setIsMobile(window.innerWidth < 768);
  }, [isOpen]);

  const open = () => {
    const mobile = typeof window !== "undefined" && window.innerWidth < 768;
    setIsMobile(mobile);
    setIsOpen(true);
    onOpenChange?.(true);
  };

  const close = useCallback(() => {
    setIsOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  useEffect(() => {
    if (!isOpen) return;
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isOpen]);

  const resolvedTrigger = typeof trigger === "function" ? trigger(isOpen) : trigger;

  return (
    <>
      <div
        ref={triggerRef}
        style={{ display: "inline-flex" }}
        className={`${
          isOpen ? "[&_.app-tooltip]:!opacity-0 [&_.app-tooltip]:!pointer-events-none" : ""
        } ${triggerClassName ?? ""}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          if (onTriggerClick) {
            onTriggerClick();
            return;
          }
          if (isOpen) close();
          else open();
        }}
      >
        {resolvedTrigger}
      </div>

      {present &&
        (isMobile && !forceDropdown ? (
          <MobileSheet
            isOpen={isOpen}
            items={mobileItems ?? items}
            mobileSeparators={mobileSeparators}
            title={title}
            mobileHeader={mobileHeader}
            onClose={close}
            showCancel={showCancel}
            showClose={showClose}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            background={background}
            itemClassName={itemClassName}
            mobileRenderItemClassName={mobileRenderItemClassName}
          />
        ) : (
          <DesktopPanel
            placement={placement}
            maxHeight={maxHeight}
            panelId={id}
            treeId={treeId}
            path={treeId}
            isOpen={isOpen}
            items={items}
            align={align}
            triggerRef={triggerRef}
            onClose={close}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            background={background}
            header={header}
            footer={footer}
            iconPosition={iconPosition}
            itemClassName={itemClassName}
            desktopPanelClassName={desktopPanelClassName}
            closeOnScroll={closeOnScroll}
          />
        ))}
    </>
  );
}
