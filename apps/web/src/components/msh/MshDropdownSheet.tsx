import { type ReactNode, useState } from "react";
import { cn } from "../../lib/cn";
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "../Icons";
import type { MshDropdownBackground, MshDropdownItem } from "./dropdownTypes";
import { MshSheet } from "./MshSheet";

interface Props {
  isOpen: boolean;
  items: MshDropdownItem[];
  title?: string | undefined;
  onClose: () => void;
  showCancel?: boolean | undefined;
  searchable?: boolean | undefined;
  searchPlaceholder?: string | undefined;
  background: MshDropdownBackground;
  itemClassName?: string | undefined;
}

interface Level {
  items: MshDropdownItem[];
  title?: ReactNode;
}

/**
 * The mobile form of a dropdown: the same items in a bottom sheet with larger touch targets.
 * Submenus open as a drill-down with a back button.
 */
export function MshDropdownSheet({
  isOpen,
  items,
  title,
  onClose,
  showCancel = false,
  searchable = false,
  searchPlaceholder = "Search…",
  background,
  itemClassName,
}: Props) {
  const [stack, setStack] = useState<Level[]>([]);
  const [query, setQuery] = useState("");
  const level: Level = stack.at(-1) ?? { items, title };
  const normalized = query.trim().toLowerCase();
  const visible = normalized
    ? level.items.filter(
        (item) =>
          !item.separator &&
          !item.render &&
          typeof item.label === "string" &&
          item.label.toLowerCase().includes(normalized),
      )
    : level.items;
  const separator =
    background === "solid" ? "border-[var(--border)]" : "border-[var(--secondary-hover)]";

  const choose = (item: MshDropdownItem): void => {
    if (item.disabled) return;
    if (item.submenu) {
      setQuery("");
      setStack((current) => [...current, { items: item.submenu?.items ?? [], title: item.label }]);
      return;
    }
    item.onClick?.(onClose);
    if (!item.keepOpen) onClose();
  };

  const header = stack.length > 0 && (
    <header className="flex min-h-[50px] shrink-0 items-center gap-2 px-3 pt-1">
      <button
        type="button"
        aria-label="Back"
        onClick={() => setStack((current) => current.slice(0, -1))}
        className="flex size-9 items-center justify-center rounded-full text-[var(--black)] hover:bg-[var(--focus)]"
      >
        <ChevronLeftIcon size={22} />
      </button>
      <h2 className="text-[20px] font-medium text-[var(--black)]">{level.title}</h2>
    </header>
  );

  return (
    <MshSheet
      isOpen={isOpen}
      onClose={onClose}
      {...(title !== undefined ? { title } : {})}
      {...(header ? { header } : {})}
      hideCloseButton
      ariaLabel={title ?? "Actions"}
      footer={
        showCancel && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-full items-center justify-center rounded-[18px] bg-[var(--secondary-hover)] text-[16px] font-semibold text-[var(--black)]"
          >
            Cancel
          </button>
        )
      }
    >
      {searchable && (
        <div className="mb-3 flex h-11 items-center gap-2 rounded-[14px] border-[3px] border-[var(--secondary-hover)] bg-[var(--focus)] px-3">
          <SearchIcon size={20} className="shrink-0 text-[var(--black)]" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-[var(--black)] placeholder:text-[var(--gray)]"
          />
        </div>
      )}
      <div role="menu" className="flex flex-col">
        {query && visible.length === 0 && (
          <p className="py-6 text-center text-[14px] font-medium text-[var(--gray)]">
            No results found
          </p>
        )}
        {visible.map((item, index) => {
          const key = item.key ?? index;
          if (item.separator)
            return <div key={key} className={`mx-6 my-1 border-t ${separator}`} />;
          if (item.render) return <div key={key}>{item.render(onClose)}</div>;

          const destructive = item.variant === "destructive";
          const asLink = Boolean(item.href && !item.disabled && !item.submenu);
          const Control = asLink ? "a" : "button";
          const iconSize = item.mobileIconSize ?? item.iconSize ?? 24;
          return (
            <Control
              key={key}
              role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={item.checked}
              href={asLink ? item.href : undefined}
              type={asLink ? undefined : "button"}
              disabled={asLink ? undefined : item.disabled}
              onClick={(event: React.MouseEvent<HTMLElement>) => {
                if (item.href && item.onClick) event.preventDefault();
                choose(item);
              }}
              className={cn(
                "flex min-h-12 w-full items-center gap-3 rounded-[18px] px-4 text-start text-[15px] font-medium transition-all duration-100 active:scale-[0.98]",
                item.disabled
                  ? "cursor-not-allowed opacity-40"
                  : destructive
                    ? "active:bg-[var(--error-background)]"
                    : "active:bg-[var(--secondary-focus)]",
                item.active && "bg-[var(--focus)]",
                destructive ? "text-[var(--bad)]" : "text-[var(--black)]",
                itemClassName,
              )}
            >
              {item.icon && (
                <span
                  style={{
                    ...(item.iconNaturalWidth ? {} : { width: iconSize }),
                    height: iconSize,
                  }}
                  className={cn(
                    "flex shrink-0 items-center justify-center",
                    destructive ? "text-[var(--bad)]" : "text-[var(--gray)]",
                  )}
                >
                  {item.icon}
                </span>
              )}
              <span className="flex-1">{item.label}</span>
              {item.badge && (
                <span className="shrink-0 text-[14px] text-[var(--gray)]">{item.badge}</span>
              )}
              {item.submenu && <ChevronRightIcon size={18} className="shrink-0 rtl:rotate-180" />}
            </Control>
          );
        })}
      </div>
    </MshSheet>
  );
}
