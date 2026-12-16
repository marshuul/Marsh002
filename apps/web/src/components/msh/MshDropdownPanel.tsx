import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useDropdownNavigation } from "../../hooks/useDropdownNavigation";
import { useDropdownScrollLock } from "../../hooks/useDropdownScrollLock";
import { useSubmenuPointerIntent } from "../../hooks/useSubmenuPointerIntent";
import { cn } from "../../lib/cn";
import { isDocumentRtl } from "../../lib/direction";
import {
  calcMenuCoords,
  calcSubmenuCoords,
  isInDropdownBranch,
  type MenuCoords,
} from "../../lib/dropdownGeometry";
import { SearchIcon } from "../Icons";
import type { MshDropdownBackground, MshDropdownItem } from "./dropdownTypes";
import { MshDropdownItemRow } from "./MshDropdownItem";
import { MshDropdownScrollArea } from "./MshDropdownScrollArea";

const SURFACES: Record<
  MshDropdownBackground,
  { background: string; border: string; blur: string }
> = {
  blurry: {
    background: "bg-[color-mix(in_srgb,var(--shiny)_80%,transparent)]",
    border: "border-[var(--secondary-hover)]",
    blur: "backdrop-blur-[8px]",
  },
  solid: { background: "bg-[var(--solid)]", border: "border-[var(--border)]", blur: "" },
  shiny: { background: "bg-[var(--shiny)]", border: "border-[var(--secondary-hover)]", blur: "" },
  black: { background: "bg-[var(--black)]", border: "border-[var(--border)]", blur: "" },
};

export function separatorClass(background: MshDropdownBackground): string {
  return background === "solid" ? "border-[var(--border)]" : "border-[var(--secondary-hover)]";
}

type Slot = ReactNode | ((close: () => void) => ReactNode);
const resolveSlot = (slot: Slot, close: () => void): ReactNode =>
  typeof slot === "function" ? slot(close) : slot;

export interface MshDropdownPanelProps {
  isOpen: boolean;
  items: MshDropdownItem[];
  triggerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: "start" | "end" | "center";
  placement?: "auto" | "right";
  maxHeight?: number | undefined;
  searchable?: boolean | undefined;
  searchPlaceholder?: string | undefined;
  background: MshDropdownBackground;
  header?: Slot | undefined;
  footer?: Slot | undefined;
  iconPosition: "start" | "end";
  itemClassName?: string | undefined;
  panelClassName?: string | undefined;
  closeOnScroll: boolean;
  /** Identifies the whole menu tree (a menu and its submenus) for outside-click handling. */
  treeId: string;
  /** Position of this panel within the tree; submenus extend their parent's path. */
  path: string;
  /** Set for submenus: the panel they open from. */
  parentPanelRef?: RefObject<HTMLDivElement | null> | undefined;
  externalPanelRef?: RefObject<HTMLDivElement | null> | undefined;
  panelId?: string | undefined;
  /** Closes just this submenu (as opposed to the whole tree). */
  onDismiss?: () => void;
  focusOnOpen?: boolean;
}

/** The floating desktop menu: positioned from its trigger, keyboard and submenu aware. */
export function MshDropdownPanel({
  isOpen,
  items,
  triggerRef,
  onClose,
  align = "start",
  placement = "auto",
  maxHeight,
  searchable,
  searchPlaceholder,
  background,
  header,
  footer,
  iconPosition,
  itemClassName,
  panelClassName,
  closeOnScroll,
  treeId,
  path,
  parentPanelRef,
  externalPanelRef,
  panelId,
  onDismiss,
  focusOnOpen = true,
}: MshDropdownPanelProps) {
  const internalPanelRef = useRef<HTMLDivElement>(null);
  const panelRef = externalPanelRef ?? internalPanelRef;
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
  useEffect(() => setIsMounted(true), []);

  /** Closes this level and returns focus to what opened it. */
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
  } = useDropdownNavigation({
    isOpen,
    items,
    searchable,
    searchQuery,
    panelRef,
    searchInputRef,
    onClose,
  });

  // ── Submenus ────────────────────────────────────────────────────────────────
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
      const anchor = panelRef.current?.querySelector<HTMLElement>(
        `[data-msh-dropdown-item="${index}"]`,
      );
      if (!anchor) return;
      submenuAnchorRef.current = anchor;
      submenuAnchorKeyRef.current = item.key ?? index;
      setFocusedIndex(index);
      setFocusSubmenu(focus);
      setOpenSubmenuIndex(index);
    },
    [displayedItems, panelRef, setFocusedIndex],
  );

  const { onItemPointerEnter, cancelPointerIntent } = useSubmenuPointerIntent({
    isOpen,
    items: displayedItems,
    openIndex: openSubmenuIndex,
    panelRef,
    anchorRef: submenuAnchorRef,
    submenuRef: submenuPanelRef,
    treeId,
    submenuPath,
    onOpen: openSubmenu,
    onDismiss: dismissSubmenu,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset submenus when the menu or query changes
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
    const notify = submenuChangeRef.current;
    notify?.(true);
    return () => notify?.(false);
  }, [isOpen, openSubmenuIndex]);

  // ── Keyboard ────────────────────────────────────────────────────────────────
  const onPanelKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !panelRef.current?.contains(event.target as Node) ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    const target = event.target as HTMLElement;
    const isSearchInput = event.target === searchInputRef.current;
    const isInput = Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
    const rtl = isDocumentRtl();

    // Escape, or "back" arrow inside a searchable submenu, closes this level.
    if (
      event.key === "Escape" ||
      (searchable && parentPanelRef && !isInput && event.key === (rtl ? "ArrowRight" : "ArrowLeft"))
    ) {
      event.preventDefault();
      event.stopPropagation();
      cancelPointerIntent();
      close();
      return;
    }
    if (
      (!isSearchInput && isInput) ||
      (!isSearchInput && !target.closest("[data-msh-dropdown-item]") && target !== panelRef.current)
    ) {
      return;
    }
    if (
      searchable &&
      !isSearchInput &&
      event.key === (rtl ? "ArrowLeft" : "ArrowRight") &&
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

  // ── Positioning ─────────────────────────────────────────────────────────────
  const updateLayout = useCallback(() => {
    const menu = panelRef.current;
    const trigger = triggerRef.current;
    if (!trigger || !menu) return;
    menu.style.setProperty("--msh-dropdown-item-gap", getComputedStyle(menu).paddingBlockStart);
    setCoords(
      parentPanelRef?.current
        ? calcSubmenuCoords(trigger, parentPanelRef.current, menu)
        : calcMenuCoords(trigger, menu, align, placement),
    );
  }, [align, placement, triggerRef, parentPanelRef, panelRef]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: panelClassName and isMounted can change the menu's size
  useLayoutEffect(() => {
    if (!isOpen) {
      setIsVisible(false);
      setSearchQuery("");
      return;
    }
    if (!triggerRef.current || !panelRef.current) return;
    updateLayout();
    if (focusOnOpen) {
      if (searchable) searchInputRef.current?.focus({ preventScroll: true });
      else if (parentPanelRef) {
        const firstItem = panelRef.current.querySelector<HTMLElement>("[data-msh-dropdown-item]");
        (firstItem ?? panelRef.current).focus({ preventScroll: true });
      } else panelRef.current.focus({ preventScroll: true });
    }
    // Reveal on the next frame so the closed styles paint first and the transition runs.
    const frame = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [
    isOpen,
    isMounted,
    panelClassName,
    triggerRef,
    searchable,
    updateLayout,
    focusOnOpen,
    parentPanelRef,
    panelRef,
  ]);

  useLayoutEffect(() => {
    if (!isOpen || !parentPanelRef || !panelRef.current) return;
    const observer = new ResizeObserver(updateLayout);
    observer.observe(panelRef.current);
    return () => observer.disconnect();
  }, [isOpen, parentPanelRef, panelRef, updateLayout]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, [isOpen, updateLayout]);

  // ── Dismissal ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen || parentPanelRef) return;
    const onMouseDown = (event: globalThis.MouseEvent) => {
      if (
        triggerRef.current?.contains(event.target as Node) ||
        isInDropdownBranch(event.target, treeId)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [isOpen, onClose, triggerRef, parentPanelRef, treeId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!parentPanelRef && event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        close();
      }
    };
    const onScroll = (event: Event) => {
      if (parentPanelRef?.current?.contains(event.target as Node)) return onDismiss?.();
      if (isInDropdownBranch(event.target, treeId)) return;
      if (!parentPanelRef) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const listenForScroll = closeOnScroll || Boolean(parentPanelRef);
    if (listenForScroll) window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (listenForScroll) window.removeEventListener("scroll", onScroll, true);
    };
  }, [isOpen, close, closeOnScroll, onClose, onDismiss, parentPanelRef, treeId]);

  // ── Item activation ─────────────────────────────────────────────────────────
  const activate = (item: MshDropdownItem, index: number, event: MouseEvent<HTMLElement>): void => {
    if (item.disabled) return;
    if (item.submenu) {
      event.preventDefault();
      event.stopPropagation();
      cancelPointerIntent();
      if (openSubmenuIndex === index && item.submenu.openOn === "click") dismissSubmenu();
      else openSubmenu(index, event.detail === 0);
      return;
    }
    // Let the browser handle modified clicks on links (new tab, etc.).
    if (
      item.href &&
      (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    ) {
      return;
    }
    if (item.href && item.onClick) event.preventDefault();
    item.onClick?.(onClose);
    if (!item.keepOpen) onClose();
  };

  if (!isMounted || typeof document === "undefined") return null;

  const surface = SURFACES[background];
  const resolvedPlaceholder = searchPlaceholder ?? "Search…";

  return (
    <>
      {createPortal(
        <div
          ref={panelRef}
          id={panelId ?? menuId}
          role="menu"
          aria-label="Actions"
          aria-labelledby={parentPanelRef ? triggerRef.current?.id : undefined}
          tabIndex={-1}
          data-msh-dropdown-panel=""
          data-msh-dropdown-tree={treeId}
          data-msh-dropdown-path={path}
          {...(!isOpen ? { inert: true } : {})}
          onKeyDown={onPanelKeyDown}
          style={{
            position: "fixed",
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            maxHeight:
              maxHeight === undefined ? coords.maxHeight : Math.min(coords.maxHeight, maxHeight),
            transformOrigin: coords.transformOrigin,
            ...(parentPanelRef ? { maxWidth: "calc(100vw - 40px)" } : {}),
          }}
          className={cn(
            "z-[10001] flex min-w-[172px] flex-col overflow-hidden rounded-[16px] border p-1 shadow-lg transition-[opacity,transform] duration-150 ease-out",
            surface.background,
            surface.border,
            surface.blur,
            isOpen && isVisible ? "scale-100 opacity-100" : "scale-[0.97] opacity-0",
            isOpen ? "pointer-events-auto" : "pointer-events-none",
            panelClassName,
          )}
        >
          {header && <div className="shrink-0">{resolveSlot(header, onClose)}</div>}

          {searchable && (
            <div className="shrink-0 pb-[var(--msh-dropdown-item-gap,4px)]">
              <div className="flex h-9 items-center gap-2 rounded-[12px] border-[3px] border-[var(--secondary-hover)] bg-[var(--focus)] px-2">
                <SearchIcon size={20} className="shrink-0 text-[var(--black)]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label={resolvedPlaceholder}
                  aria-controls={panelId ?? menuId}
                  aria-activedescendant={activeIndex >= 0 ? getItemId(activeIndex) : undefined}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    onPanelKeyDown(event);
                    event.stopPropagation();
                  }}
                  placeholder={resolvedPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-[var(--black)] placeholder:text-[var(--gray)] focus:placeholder:opacity-0"
                />
              </div>
            </div>
          )}

          <MshDropdownScrollArea
            open={isOpen}
            contentClassName="flex flex-col gap-[var(--msh-dropdown-item-gap,4px)]"
          >
            {searchable && searchQuery && displayedItems.length === 0 && (
              <div className="flex items-center justify-center py-5 text-[13px] font-medium text-[var(--gray)]">
                No results found
              </div>
            )}
            {displayedItems.map((item, index) => {
              const key = item.key ?? index;
              if (item.separator) {
                return (
                  <div
                    key={key}
                    className={`mx-1 my-0.5 shrink-0 border-t ${separatorClass(background)}`}
                  />
                );
              }
              if (item.render) return <Fragment key={key}>{item.render(onClose)}</Fragment>;
              return (
                <MshDropdownItemRow
                  key={key}
                  item={item}
                  itemId={getItemId(index)}
                  index={index}
                  isMenuOpen={isOpen}
                  searchable={Boolean(searchable)}
                  isHighlighted={index === activeIndex}
                  isTabStop={!searchable || index === (activeIndex >= 0 ? activeIndex : firstIndex)}
                  isSubmenuOpen={openSubmenuIndex === index}
                  submenuId={`${getItemId(index)}-submenu`}
                  iconPosition={iconPosition}
                  className={itemClassName}
                  onPointerEnter={onItemPointerEnter}
                  onFocus={() => {
                    setFocusedIndex(index);
                    if (openSubmenuIndex !== null && openSubmenuIndex !== index) dismissSubmenu();
                  }}
                  onActivate={(event) => activate(item, index, event)}
                />
              );
            })}
          </MshDropdownScrollArea>

          {footer && <div className="shrink-0">{resolveSlot(footer, onClose)}</div>}
        </div>,
        document.fullscreenElement ?? document.body,
      )}
      {isOpen && submenu && openSubmenuIndex !== null && !openSubmenuItem?.disabled && (
        <MshDropdownPanel
          key={submenuPath}
          isOpen
          items={submenu.items}
          align="start"
          triggerRef={submenuAnchorRef}
          parentPanelRef={panelRef}
          externalPanelRef={submenuPanelRef}
          panelId={`${getItemId(openSubmenuIndex)}-submenu`}
          treeId={treeId}
          path={submenuPath}
          onClose={onClose}
          onDismiss={dismissSubmenu}
          focusOnOpen={focusSubmenu}
          searchable={submenu.searchable}
          searchPlaceholder={submenu.searchPlaceholder}
          background={submenu.background ?? background}
          header={submenu.header}
          footer={submenu.footer}
          iconPosition={submenu.iconPosition ?? iconPosition}
          itemClassName={submenu.itemClassName ?? itemClassName}
          panelClassName={submenu.panelClassName}
          closeOnScroll={closeOnScroll}
        />
      )}
    </>
  );
}
