import { cloneElement, isValidElement, type MouseEvent, type ReactElement } from "react";
import { cn } from "../../lib/cn";
import { ChevronRightIcon } from "../Icons";
import type { MshDropdownItem as ItemData } from "./dropdownTypes";

interface Props {
  item: ItemData;
  itemId: string;
  /** Index in the displayed list. Used for keyboard navigation and submenu anchoring. */
  index: number;
  isMenuOpen: boolean;
  searchable: boolean;
  /** The keyboard-highlighted row (searchable menus keep focus in the search box). */
  isHighlighted: boolean;
  isTabStop: boolean;
  isSubmenuOpen: boolean;
  submenuId?: string | undefined;
  iconPosition: "start" | "end";
  className?: string | undefined;
  onPointerEnter: (event: React.PointerEvent<HTMLElement>) => void;
  onFocus: () => void;
  onActivate: (event: MouseEvent<HTMLElement>) => void;
}

/** One selectable row in the desktop dropdown panel. */
export function MshDropdownItemRow({
  item,
  itemId,
  index,
  isMenuOpen,
  searchable,
  isHighlighted,
  isTabStop,
  isSubmenuOpen,
  submenuId,
  iconPosition,
  className,
  onPointerEnter,
  onFocus,
  onActivate,
}: Props) {
  const destructive = item.variant === "destructive";
  const active = item.active && !destructive;
  const searchActive = searchable && active;
  const asLink = Boolean(item.href && !item.disabled && !item.submenu);
  const Control = asLink ? "a" : "button";
  const iconSize = item.desktopIconSize ?? item.iconSize ?? 18;

  const icon = item.icon && (
    <span
      style={{ ...(item.iconNaturalWidth ? {} : { width: iconSize }), height: iconSize }}
      className={cn(
        "flex shrink-0 items-center justify-center",
        destructive ? "text-[var(--error-text)]" : "text-[var(--gray)]",
      )}
    >
      {item.iconNaturalWidth || !isValidElement(item.icon)
        ? item.icon
        : cloneElement(item.icon as ReactElement<{ size?: number }>, { size: iconSize })}
    </span>
  );
  const label = <span className="flex-1 truncate">{item.label}</span>;
  const badge = item.badge && <span className="shrink-0 text-[var(--gray)]">{item.badge}</span>;

  return (
    <Control
      id={itemId}
      data-msh-dropdown-item={item.disabled ? undefined : index}
      role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={item.checked}
      aria-haspopup={item.submenu ? "menu" : undefined}
      aria-expanded={item.submenu ? isSubmenuOpen : undefined}
      aria-controls={item.submenu && isSubmenuOpen ? submenuId : undefined}
      href={asLink ? item.href : undefined}
      type={asLink ? undefined : "button"}
      disabled={asLink ? undefined : item.disabled}
      tabIndex={isMenuOpen && !item.disabled && isTabStop ? 0 : -1}
      onContextMenu={(event: MouseEvent<HTMLElement>) => {
        if (event.currentTarget instanceof HTMLButtonElement) {
          item.onContextMenu?.(event as MouseEvent<HTMLButtonElement>);
        }
      }}
      onPointerEnter={onPointerEnter}
      onFocus={onFocus}
      onClick={onActivate}
      className={cn(
        "flex h-[34px] w-full shrink-0 items-center gap-2 rounded-[12px] px-2 text-start text-[15px] font-medium transition-colors duration-100",
        item.disabled
          ? "cursor-not-allowed opacity-40"
          : destructive
            ? "cursor-pointer hover:bg-[var(--error-background)]"
            : searchActive
              ? "cursor-pointer hover:bg-[var(--transparency)]"
              : "cursor-pointer hover:bg-[var(--focus)]",
        active && (searchable ? "bg-[var(--transparency)]" : "bg-[var(--focus)]"),
        searchable && isMenuOpen && isHighlighted && !active && "!bg-[var(--secondary-hover)]",
        destructive
          ? "text-[var(--error-text)]"
          : searchActive
            ? "text-[var(--color)]"
            : "text-[var(--black)]",
        className,
      )}
    >
      {iconPosition === "end" ? (
        <>
          {label}
          {badge}
          {icon}
        </>
      ) : (
        <>
          {icon}
          {label}
          {badge}
        </>
      )}
      {item.submenu && <ChevronRightIcon size={16} className="shrink-0 rtl:rotate-180" />}
    </Control>
  );
}
