import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MshDropdownItem, SmartDropdownSubmenu } from "../components/ui/MshDropdown";

interface MobileDropdownLevel {
  index: number;
  key?: string;
  query: string;
  focusedIndex: number;
}

export interface MobileDropdownFocusRequest {
  index: number | "first";
  search: boolean;
}

export function useMobileDropdownSubmenus(
  items: MshDropdownItem[],
  title: string | undefined,
  isOpen: boolean,
) {
  const [levels, setLevels] = useState<MobileDropdownLevel[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const focusRequestRef = useRef<MobileDropdownFocusRequest | null>(null);
  let currentItems = items;
  let currentConfig: SmartDropdownSubmenu | undefined;
  let currentTitle = title;
  let validDepth = 0;
  for (const level of levels) {
    const item =
      level.key === undefined
        ? currentItems[level.index]
        : currentItems.find((candidate) => candidate.key === level.key);
    if (!item?.submenu || item.disabled) break;
    currentConfig = item.submenu;
    currentItems = currentConfig.mobileItems ?? currentConfig.items;
    currentTitle =
      currentConfig.title ?? (typeof item.label === "string" ? item.label : currentTitle);
    validDepth++;
  }

  useLayoutEffect(() => {
    if (!isOpen) {
      setLevels([]);
      setSearchQuery("");
      focusRequestRef.current = null;
    } else if (validDepth < levels.length) {
      setLevels((previous) => previous.slice(0, validDepth));
      setSearchQuery("");
      focusRequestRef.current = { index: "first", search: false };
    }
  }, [isOpen, validDepth, levels.length]);

  const pathKey = JSON.stringify(levels.map((level) => [level.key, level.index]));
  const configRef = useRef(currentConfig);
  configRef.current = currentConfig;
  useEffect(() => {
    if (!isOpen || !configRef.current) return;
    const onChange = configRef.current.onOpenChange;
    onChange?.(true);
    return () => onChange?.(false);
  }, [isOpen, pathKey]);

  const openSubmenu = (item: MshDropdownItem, focusedIndex: number, keyboard: boolean): void => {
    if (!item.submenu || item.disabled) return;
    const index = currentItems.indexOf(item);
    if (index < 0) return;
    setLevels((previous) => [
      ...previous,
      { index, key: item.key, query: searchQuery, focusedIndex },
    ]);
    setSearchQuery("");
    focusRequestRef.current = {
      index: "first",
      search: keyboard && Boolean(item.submenu.searchable),
    };
  };

  const back = (): void => {
    const level = levels[levels.length - 1];
    if (!level) return;
    setLevels((previous) => previous.slice(0, -1));
    setSearchQuery(level.query);
    focusRequestRef.current = { index: level.focusedIndex, search: false };
  };

  return {
    currentItems,
    currentConfig,
    currentTitle,
    searchQuery,
    setSearchQuery,
    depth: validDepth,
    pathKey,
    focusRequestRef,
    openSubmenu,
    back,
  };
}
