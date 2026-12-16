import type { MouseEvent, ReactNode } from "react";

export type MshDropdownBackground = "blurry" | "solid" | "shiny" | "black";

export interface MshDropdownItem {
  /** Stable key. Falls back to the item's index. */
  key?: string;
  label?: ReactNode;
  icon?: ReactNode;
  /** Icon box size in px. Defaults to 18 on desktop and 24 in the mobile sheet. */
  iconSize?: number;
  desktopIconSize?: number;
  mobileIconSize?: number;
  /** Let the icon keep its own width instead of a square box. */
  iconNaturalWidth?: boolean;
  /** Called when the item is chosen. The menu closes afterwards unless `keepOpen` is set. */
  onClick?: (close: () => void) => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Renders a link instead of a button. */
  href?: string;
  variant?: "default" | "destructive";
  /** Trailing text or element, such as a keyboard shortcut. */
  badge?: ReactNode;
  disabled?: boolean;
  /** Marks the current choice (highlighted). */
  active?: boolean;
  /** Makes the item a checkbox menu item with this state. */
  checked?: boolean;
  keepOpen?: boolean;
  /** Renders a divider line instead of an item. */
  separator?: boolean;
  /** Renders custom content in place of the item. */
  render?: (close: () => void) => ReactNode;
  submenu?: MshDropdownSubmenu;
}

export interface MshDropdownSubmenu {
  items: MshDropdownItem[];
  /** "hover" opens on pointer hover (default); "click" only on click. */
  openOn?: "hover" | "click";
  searchable?: boolean;
  searchPlaceholder?: string;
  background?: MshDropdownBackground;
  header?: ReactNode | ((close: () => void) => ReactNode);
  footer?: ReactNode | ((close: () => void) => ReactNode);
  iconPosition?: "start" | "end";
  itemClassName?: string;
  panelClassName?: string;
  onOpenChange?: (isOpen: boolean) => void;
}

export interface MshDropdownProps {
  /** The element that opens the menu. May be a function of the open state. */
  trigger: ReactNode | ((isOpen: boolean) => ReactNode);
  items: MshDropdownItem[];
  /** Items to use in the mobile sheet instead of `items`. */
  mobileItems?: MshDropdownItem[];
  /** Always use the floating panel, even on narrow screens. */
  forceDropdown?: boolean;
  /** Runs instead of toggling the menu when the trigger is clicked. */
  onTriggerClick?: () => void;
  /** "right" opens beside the trigger (for side navigation) instead of below or above. */
  placement?: "auto" | "right";
  align?: "start" | "end" | "center";
  maxHeight?: number;
  id?: string;
  /** Title shown at the top of the mobile sheet. */
  title?: string;
  showCancel?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Surface style. Blurry (translucent) by default; "solid" is opaque. */
  background?: MshDropdownBackground;
  header?: ReactNode | ((close: () => void) => ReactNode);
  footer?: ReactNode | ((close: () => void) => ReactNode);
  iconPosition?: "start" | "end";
  onOpenChange?: (isOpen: boolean) => void;
  /** Controlled open state. */
  open?: boolean;
  /** Close when the page scrolls. Default true. */
  closeOnScroll?: boolean;
  itemClassName?: string;
  panelClassName?: string;
  triggerClassName?: string;
}
