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

/** Opens at the logical end, flips at viewport edges, and aligns with the row. */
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
  const gap = 8;
  const minLeft = edge + safeArea.left;
  const maxRight = window.innerWidth - edge - safeArea.right;
  const minTop = edge + safeArea.top;
  const maxHeight = Math.max(80, window.innerHeight - minTop - edge);
  const natural = Math.min(menu.offsetWidth || 172, maxRight - minLeft);
  const needed = maxWidth === undefined ? natural : Math.min(natural, MIN_WIDTH);
  const height = Math.min(menu.scrollHeight, maxHeight);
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
    top: Math.max(minTop, Math.min(row.top - 4, window.innerHeight - edge - height)),
    left,
    maxHeight,
    maxWidth: limit,
    transformOrigin: `top ${openRight ? "left" : "right"}`,
  };
}
