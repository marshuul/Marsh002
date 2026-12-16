import { isDocumentRtl } from "./direction";

export interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
  transformOrigin: string;
}

export interface PointerPoint {
  x: number;
  y: number;
}

const GAP = 8;
const FALLBACK_WIDTH = 172;

/** Opens beside the trigger, flipping to the other side when there is no room. */
function sideCoords(trigger: HTMLElement, menu: HTMLElement): MenuCoords {
  const rect = trigger.getBoundingClientRect();
  const width = menu.offsetWidth || FALLBACK_WIDTH;
  const height = menu.offsetHeight || 200;
  const edge = 12;

  const spaceRight = window.innerWidth - rect.right - GAP - edge;
  const spaceLeft = rect.left - GAP - edge;
  const openRight = spaceRight >= width || spaceRight >= spaceLeft;
  const left = openRight ? rect.right + GAP : Math.max(edge, rect.left - GAP - width);

  return {
    top: Math.max(edge, Math.min(rect.top, window.innerHeight - height - edge)),
    left,
    maxHeight: window.innerHeight - edge * 2,
    transformOrigin: `top ${openRight ? "left" : "right"}`,
  };
}

/** Positions a menu below (or above, if there is more room) its trigger, inside the viewport. */
export function calcMenuCoords(
  trigger: HTMLElement,
  menu: HTMLElement,
  align: "start" | "end" | "center",
  placement: "auto" | "right" = "auto",
): MenuCoords {
  if (placement === "right") return sideCoords(trigger, menu);

  const rect = trigger.getBoundingClientRect();
  const width = menu.offsetWidth || FALLBACK_WIDTH;
  const edge = 20;

  const spaceBelow = window.innerHeight - rect.bottom - GAP - edge;
  const spaceAbove = rect.top - GAP - edge;
  const openBelow = spaceBelow >= spaceAbove;
  const maxHeight = Math.max(80, openBelow ? spaceBelow : spaceAbove);

  const rtl = isDocumentRtl();
  let preferredLeft: number;
  if (align === "end") preferredLeft = rtl ? rect.left : rect.right - width;
  else if (align === "center") preferredLeft = rect.left + rect.width / 2 - width / 2;
  else preferredLeft = rtl ? rect.right - width : rect.left;
  const left = Math.max(edge, Math.min(preferredLeft, window.innerWidth - width - edge));

  return {
    ...(openBelow ? { top: rect.bottom + GAP } : { bottom: window.innerHeight - rect.top + GAP }),
    left,
    maxHeight,
    transformOrigin: `${openBelow ? "top" : "bottom"} ${left + width / 2 < rect.left + rect.width / 2 ? "left" : "right"}`,
  };
}

/** Opens a submenu at the logical end of its parent, flipping at the edges, aligned to the row. */
export function calcSubmenuCoords(
  anchor: HTMLElement,
  parent: HTMLElement,
  menu: HTMLElement,
): MenuCoords {
  const row = anchor.getBoundingClientRect();
  const panel = parent.getBoundingClientRect();
  const edge = 20;
  const minLeft = edge;
  const maxRight = window.innerWidth - edge;
  const minTop = edge;
  const maxHeight = Math.max(80, window.innerHeight - minTop - edge);
  const width = Math.min(menu.offsetWidth || FALLBACK_WIDTH, maxRight - minLeft);
  const height = Math.min(menu.scrollHeight, maxHeight);

  const spaceRight = maxRight - panel.right - GAP;
  const spaceLeft = panel.left - GAP - minLeft;
  const rtl = isDocumentRtl();
  const openRight = rtl
    ? !(spaceLeft >= width || spaceLeft >= spaceRight)
    : spaceRight >= width || spaceRight >= spaceLeft;
  const left = Math.max(
    minLeft,
    Math.min(openRight ? panel.right + GAP : panel.left - GAP - width, maxRight - width),
  );

  return {
    top: Math.max(minTop, Math.min(row.top - 4, window.innerHeight - edge - height)),
    left,
    maxHeight,
    transformOrigin: `top ${openRight ? "left" : "right"}`,
  };
}

/** A forgiving triangle from the pointer toward the facing edge of the submenu (or its row). */
export function isInSubmenuCorridor(
  point: PointerPoint,
  origin: PointerPoint,
  destination: DOMRect,
): boolean {
  const toRight = destination.left + destination.width / 2 > origin.x;
  const edge = toRight ? destination.left : destination.right;
  const apex = { x: origin.x + (toRight ? -8 : 8), y: origin.y };
  const top = { x: edge + (toRight ? 8 : -8), y: destination.top - 8 };
  const bottom = { x: top.x, y: destination.bottom + 8 };
  const cross = (a: PointerPoint, b: PointerPoint): number =>
    (point.x - b.x) * (a.y - b.y) - (a.x - b.x) * (point.y - b.y);
  const signs = [cross(apex, top), cross(top, bottom), cross(bottom, apex)];
  return !(signs.some((value) => value < 0) && signs.some((value) => value > 0));
}

/** Whether `target` is inside the open menu tree (optionally only a given branch path). */
export function isInDropdownBranch(
  target: EventTarget | null,
  treeId: string,
  path?: string,
): boolean {
  if (!(target instanceof Element)) return false;
  const panel = target.closest<HTMLElement>("[data-msh-dropdown-tree]");
  if (panel?.dataset.mshDropdownTree !== treeId) return false;
  const targetPath = panel.dataset.mshDropdownPath;
  return !path || targetPath === path || Boolean(targetPath?.startsWith(`${path}/`));
}
