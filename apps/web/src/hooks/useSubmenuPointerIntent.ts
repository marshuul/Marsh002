import type { PointerEvent, RefObject } from "react";
import { useCallback, useEffect, useRef } from "react";
import type { MshDropdownItem } from "../components/ui/MshDropdown";
import type { DropdownPointerPoint } from "../lib/dropdownSubmenu";
import { isInDropdownBranch, isInSubmenuCorridor } from "../lib/dropdownSubmenu";

interface SubmenuPointerIntentOptions {
  isOpen: boolean;
  items: MshDropdownItem[];
  openIndex: number | null;
  panelRef: RefObject<HTMLDivElement | null>;
  anchorRef: RefObject<HTMLElement | null>;
  submenuRef: RefObject<HTMLDivElement | null>;
  treeId: string;
  submenuPath: string;
  onOpen: (index: number, focus: boolean) => void;
  onDismiss: () => void;
}

const HOVER_DELAY_MS = 120;
/** On the way to an open submenu the pointer may cross other rows. Stopping on one opens it. */
const REST_DELAY_MS = 220;

export function useSubmenuPointerIntent(options: SubmenuPointerIntentOptions) {
  const latest = useRef(options);
  latest.current = options;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<number | null>(null);
  const originRef = useRef<DropdownPointerPoint | null>(null);
  const regionRef = useRef<"anchor" | "submenu">("anchor");
  const lastPointRef = useRef<DropdownPointerPoint | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const schedule = useCallback(
    (index: number | null, delay = HOVER_DELAY_MS) => {
      if (timerRef.current !== null && pendingRef.current === index) return;
      cancel();
      pendingRef.current = index;
      if (latest.current.openIndex === index) return;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (index === null) latest.current.onDismiss();
        else latest.current.onOpen(index, false);
      }, delay);
    },
    [cancel],
  );

  const handleMove = useCallback(
    (target: EventTarget | null, point: DropdownPointerPoint) => {
      const current = latest.current;
      lastPointRef.current = point;
      const row =
        target instanceof Element
          ? target.closest<HTMLElement>("[data-smart-dropdown-item]")
          : null;
      const index =
        row && current.panelRef.current?.contains(row)
          ? Number(row.dataset.smartDropdownItem)
          : null;
      const item = index === null ? undefined : current.items[index];
      const candidate =
        item?.submenu && !item.disabled && (item.submenu.openOn ?? "hover") === "hover"
          ? index
          : null;
      const openItem = current.openIndex === null ? undefined : current.items[current.openIndex];
      const hoverOpen = openItem?.submenu && (openItem.submenu.openOn ?? "hover") === "hover";

      if (current.openIndex !== null) {
        const inAnchor = current.anchorRef.current?.contains(target as Node);
        const inSubmenu = isInDropdownBranch(target, current.treeId, current.submenuPath);
        if (inAnchor || inSubmenu) {
          originRef.current = point;
          regionRef.current = inSubmenu ? "submenu" : "anchor";
          cancel();
          return;
        }
        const destination =
          regionRef.current === "anchor" ? current.submenuRef.current : current.anchorRef.current;
        if (
          hoverOpen &&
          originRef.current &&
          destination &&
          isInSubmenuCorridor(point, originRef.current, destination.getBoundingClientRect())
        ) {
          cancel();
          if (candidate !== null) schedule(candidate, REST_DELAY_MS);
          return;
        }
        // Click mode stays open until toggled, dismissed, or another submenu opens.
        if (!hoverOpen && candidate === null) return;
      }
      schedule(candidate);
    },
    [cancel, schedule],
  );

  useEffect(() => {
    cancel();
    originRef.current = lastPointRef.current;
    regionRef.current = "anchor";
  }, [options.openIndex, options.isOpen, cancel]);

  const hasSubmenus = options.items.some((item) => item.submenu && !item.disabled);
  useEffect(() => {
    if (!options.isOpen || !hasSubmenus) return;
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "mouse")
        handleMove(event.target, { x: event.clientX, y: event.clientY });
    };
    const leave = () => {
      const current = latest.current;
      const item = current.openIndex === null ? undefined : current.items[current.openIndex];
      if (!item?.submenu || (item.submenu.openOn ?? "hover") === "hover") schedule(null);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerleave", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      cancel();
    };
  }, [options.isOpen, hasSubmenus, handleMove, schedule, cancel]);

  const onItemPointerEnter = (event: PointerEvent<HTMLElement>): void => {
    if (event.pointerType === "mouse")
      handleMove(event.currentTarget, { x: event.clientX, y: event.clientY });
  };

  return { onItemPointerEnter, cancelPointerIntent: cancel };
}
