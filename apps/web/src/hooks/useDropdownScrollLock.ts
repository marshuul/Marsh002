import { useEffect } from "react";
import { isInDropdownBranch } from "../lib/dropdownSubmenu";

/** Keep native scrolling inside the open menu tree. */
export function useDropdownScrollLock(active: boolean, treeId: string): void {
  useEffect(() => {
    if (!active) return;

    const canScroll = (target: EventTarget | null, deltaX: number, deltaY: number): boolean => {
      if (!isInDropdownBranch(target, treeId) || !(target instanceof Element)) return false;
      const panel = target.closest<HTMLElement>("[data-smart-dropdown-tree]");
      for (let element: Element | null = target; element; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (deltaY && /^(auto|scroll)$/.test(style.overflowY)) {
          const max = element.scrollHeight - element.clientHeight;
          if (deltaY < 0 ? element.scrollTop > 0 : element.scrollTop < max - 1) return true;
        }
        if (deltaX && /^(auto|scroll)$/.test(style.overflowX)) {
          const max = element.scrollWidth - element.clientWidth;
          const position =
            style.direction === "rtl" ? max + element.scrollLeft : element.scrollLeft;
          if (deltaX < 0 ? position > 0 : position < max - 1) return true;
        }
        if (element === panel) break;
      }
      return false;
    };

    const onWheel = (event: WheelEvent): void => {
      // Browser zoom and custom controls retain their existing behavior.
      if (event.ctrlKey || event.defaultPrevented) return;
      if (!canScroll(event.target, event.deltaX, event.deltaY)) event.preventDefault();
    };
    let touch: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent): void => {
      const point = event.touches.length === 1 ? event.touches[0] : undefined;
      touch = point ? { x: point.clientX, y: point.clientY } : null;
    };
    const onTouchMove = (event: TouchEvent): void => {
      const point = event.touches.length === 1 ? event.touches[0] : undefined;
      if (!point || !touch || event.defaultPrevented) return;
      const deltaX = touch.x - point.clientX;
      const deltaY = touch.y - point.clientY;
      touch = { x: point.clientX, y: point.clientY };
      if (!canScroll(event.target, deltaX, deltaY)) event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const target = event.target;
      // Preserve text editing, native form controls, and Space activation.
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select") ||
          (event.key === " " && target.closest("button, a[href], summary, [role='button']")))
      )
        return;
      let deltaX = 0;
      let deltaY = 0;
      switch (event.key) {
        case "ArrowLeft":
          deltaX = -1;
          break;
        case "ArrowRight":
          deltaX = 1;
          break;
        case "ArrowUp":
        case "PageUp":
        case "Home":
          deltaY = -1;
          break;
        case "ArrowDown":
        case "PageDown":
        case "End":
          deltaY = 1;
          break;
        case " ":
          deltaY = event.shiftKey ? -1 : 1;
          break;
        default:
          return;
      }
      if (!canScroll(target, deltaX, deltaY)) event.preventDefault();
    };

    document.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [active, treeId]);
}
