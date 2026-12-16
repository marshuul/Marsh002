import { Link } from "react-router-dom";
import { SETTINGS_GROUPS, settingsHref } from "./settingsNavigation";

/** Big screens: the menu beside the settings page. */
export default function SettingsMenu({ activeId }: { activeId: string }) {
  return (
    <nav
      aria-label="Settings"
      className="sticky top-[70px] w-[220px] shrink-0 flex flex-col gap-[6px]"
    >
      {SETTINGS_GROUPS.map((group) => (
        <div key={group.label ?? "general"} className="flex flex-col gap-[6px]">
          {group.label && (
            <p className="text-[14px] font-[600] text-[var(--gray)] pt-[10px] px-[8px] opacity-60 whitespace-nowrap">
              {group.label}
            </p>
          )}
          {group.pages.map(({ id, label, icon }) => (
            <Link
              key={id}
              to={settingsHref(id)}
              aria-current={id === activeId ? "page" : undefined}
              className={`h-[38px] flex items-center gap-[10px] px-[10px] rounded-[14px] font-[500] text-[16px] outline-none transition-colors whitespace-nowrap ${
                id === activeId
                  ? "bg-[var(--focus)] text-[var(--black)] shadow-sm"
                  : "text-[var(--gray)] hover:bg-[var(--hover)] hover:text-[var(--text)] focus-visible:bg-[var(--hover)]"
              }`}
            >
              {icon}
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
