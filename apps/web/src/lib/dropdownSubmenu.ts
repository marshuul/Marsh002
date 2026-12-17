export interface DropdownPointerPoint {
  x: number;
  y: number;
}

/** A forgiving triangle toward the facing edge of the destination menu/row. */
export function isInSubmenuCorridor(
  point: DropdownPointerPoint,
  origin: DropdownPointerPoint,
  destination: DOMRect,
): boolean {
  const toRight = destination.left + destination.width / 2 > origin.x;
  const edge = toRight ? destination.left : destination.right;
  const apex = { x: origin.x + (toRight ? -8 : 8), y: origin.y };
  const top = { x: edge + (toRight ? 8 : -8), y: destination.top - 8 };
  const bottom = { x: top.x, y: destination.bottom + 8 };
  const cross = (a: DropdownPointerPoint, b: DropdownPointerPoint): number =>
    (point.x - b.x) * (a.y - b.y) - (a.x - b.x) * (point.y - b.y);
  const signs = [cross(apex, top), cross(top, bottom), cross(bottom, apex)];
  return !(signs.some((value) => value < 0) && signs.some((value) => value > 0));
}

export function isInDropdownBranch(
  target: EventTarget | null,
  treeId: string,
  path?: string,
): boolean {
  if (!(target instanceof Element)) return false;
  const panel = target.closest<HTMLElement>("[data-smart-dropdown-tree]");
  if (panel?.dataset.smartDropdownTree !== treeId) return false;
  const targetPath = panel.dataset.smartDropdownPath;
  return !path || targetPath === path || Boolean(targetPath?.startsWith(`${path}/`));
}

/** A menu with a width limit may get this narrow before it opens on the other side. */
const MIN_WIDTH = 170;
/** A row near the top of the window leaves less than this above it, so its menu hangs lower. */
const MIN_HEIGHT = 240;

/** Opens at the logical end, flips at viewport edges, and ends where the row ends. */
export function calcSubmenuCoords(
  anchor: HTMLElement,
  parent: HTMLElement,
  menu: HTMLElement,
  safeArea: { top: number; left: number; right: number },
  maxWidth?: number,
) {
  const row = anchor.getBoundingClientRect();
  const panel = parent.getBoundingClientRect();
  const edge = maxWidth === undefined ? 20 : 12;
  const gap = 2;
  const minLeft = edge + safeArea.left;
  const maxRight = window.innerWidth - edge - safeArea.right;
  const minTop = edge + safeArea.top;
  const natural = Math.min(menu.offsetWidth || 172, maxRight - minLeft);
  const needed = maxWidth === undefined ? natural : Math.min(natural, MIN_WIDTH);
  const end = Math.min(
    Math.max(row.bottom, minTop + Math.min(menu.scrollHeight, MIN_HEIGHT)),
    window.innerHeight - edge,
  );
  const rightSpace = maxRight - panel.right - gap;
  const leftSpace = panel.left - gap - minLeft;
  const preferRight = document.documentElement.dir !== "rtl";
  const openRight = preferRight
    ? rightSpace >= needed || rightSpace >= leftSpace
    : !(leftSpace >= needed || leftSpace >= rightSpace);
  const limit =
    maxWidth === undefined ? undefined : Math.min(maxWidth, openRight ? rightSpace : leftSpace);
  const width = Math.min(natural, limit ?? natural);
  const left = Math.max(
    minLeft,
    Math.min(openRight ? panel.right + gap : panel.left - gap - width, maxRight - width),
  );
  return {
    bottom: window.innerHeight - end,
    left,
    maxHeight: Math.max(80, end - minTop),
    maxWidth: limit,
    transformOrigin: `bottom ${openRight ? "left" : "right"}`,
  };
}
