import type { KeyboardEvent, RefObject } from "react";
import { useId, useLayoutEffect, useMemo, useState } from "react";
import type { MshDropdownItem } from "../components/msh/dropdownTypes";

interface DropdownNavigationOptions {
  isOpen: boolean;
  items: MshDropdownItem[];
  searchable?: boolean;
  searchQuery: string;
  panelRef: RefObject<HTMLDivElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
}

export function useDropdownNavigation({
  isOpen,
  items,
  searchable,
  searchQuery,
  panelRef,
  searchInputRef,
  onClose,
}: DropdownNavigationOptions) {
  const menuId = useId();
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const displayedItems = useMemo(
    () =>
      searchable && searchQuery
        ? items.filter(
            (item) =>
              !item.separator &&
              !item.render &&
              typeof item.label === "string" &&
              item.label.toLowerCase().includes(searchQuery.toLowerCase()),
          )
        : items,
    [items, searchable, searchQuery],
  );
  const navigableIndices = useMemo(
    () =>
      displayedItems.flatMap((item, index) =>
        !item.separator && !item.render && !item.disabled ? [index] : [],
      ),
    [displayedItems],
  );
  const firstIndex = navigableIndices[0] ?? -1;
  const initialIndex = !searchQuery
    ? (navigableIndices.find((index) => displayedItems[index]?.active) ?? firstIndex)
    : firstIndex;
  const activeIndex = searchable
    ? navigableIndices.includes(focusedIndex)
      ? focusedIndex
      : initialIndex
    : -1;
  const getItemId = (index: number): string => `${menuId}-item-${index}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the highlight whenever the query changes
  useLayoutEffect(() => {
    setFocusedIndex(isOpen && searchable ? initialIndex : -1);
  }, [isOpen, searchable, searchQuery, initialIndex]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keep the highlighted row in view as the query changes
  useLayoutEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    // Portalled menus finish mounting/measuring after the opening layout effect.
    const frame = requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(`[data-msh-dropdown-item="${activeIndex}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, activeIndex, searchQuery, panelRef]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (
      !isOpen ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;

    const target = event.target as HTMLElement;
    // React portal events can bubble through an ancestor menu's component tree.
    if (!panelRef.current?.contains(target)) return;
    const isSearchInput = target === searchInputRef.current;
    // Embedded custom controls keep their own keyboard behavior.
    if (
      !isSearchInput &&
      (target.closest("input, textarea, select, [contenteditable='true']") ||
        (!target.closest("[data-msh-dropdown-item]") && target !== panelRef.current))
    )
      return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    // Menus without search use the buttons' native Tab/Enter behavior.
    if (!searchable) return;
    if (event.key === "Tab") {
      onClose();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (activeIndex >= 0) {
        panelRef.current
          ?.querySelector<HTMLElement>(`[data-msh-dropdown-item="${activeIndex}"]`)
          ?.click();
      }
      return;
    }

    const currentIndex = navigableIndices.indexOf(activeIndex);
    let nextIndex: number;
    switch (event.key) {
      case "ArrowDown":
        nextIndex = Math.min(currentIndex + 1, navigableIndices.length - 1);
        break;
      case "ArrowUp":
        nextIndex = currentIndex < 0 ? navigableIndices.length - 1 : Math.max(0, currentIndex - 1);
        break;
      case "Home":
        if (isSearchInput) return;
        nextIndex = 0;
        break;
      case "End":
        if (isSearchInput) return;
        nextIndex = navigableIndices.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    const itemIndex = navigableIndices[nextIndex] ?? -1;
    setFocusedIndex(itemIndex);
    if (!isSearchInput && itemIndex >= 0) {
      panelRef.current
        ?.querySelector<HTMLElement>(`[data-msh-dropdown-item="${itemIndex}"]`)
        ?.focus({ preventScroll: true });
    }
  };

  return {
    displayedItems,
    activeIndex,
    firstIndex,
    menuId,
    getItemId,
    setFocusedIndex,
    handleKeyDown,
  };
}
