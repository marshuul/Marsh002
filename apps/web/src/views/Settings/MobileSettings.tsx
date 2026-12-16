import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type MouseEvent, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowIcon, TopIcon } from "../../assets/icons";
import { CompactSettingsContext } from "../../contexts/SettingsContext";
import { useTranslation } from "../../lib/i18n";
import SettingsSlidePanel, { SETTINGS_SLIDE_TRANSITION } from "./SettingsSlidePanel";
import { SETTINGS_GROUPS, type SettingsPage, settingsHref } from "./settingsNavigation";
import { useSettingsHistory } from "./useSettingsHistory";

/** Small screens: a list of pages, and the opened page slides in over it. */
export default function MobileSettings() {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const { page, openPage, goBack } = useSettingsHistory();
  const open = page !== null;
  const lastLink = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && open) {
        event.preventDefault();
        goBack();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [goBack, open]);

  const renderLink = ({ id, label, icon }: SettingsPage) => (
    <Link
      key={id}
      to={settingsHref(id)}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        lastLink.current = event.currentTarget;
        openPage(id);
      }}
      className="flex w-full min-h-[40px] items-center gap-[12px] rounded-[14px] px-[14px] py-[6px] text-start text-[16px] font-[500] text-[var(--black)] outline-none transition-colors hover:bg-[var(--hover)] focus-visible:bg-[var(--focus)] active:bg-[var(--focus)]"
    >
      <span aria-hidden="true" className="flex w-[32px] shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
      <TopIcon
        aria-hidden="true"
        width={26}
        height={26}
        className="shrink-0 rotate-90 text-[var(--gray)]"
      />
    </Link>
  );

  return (
    <CompactSettingsContext.Provider value={true}>
      <div data-settings-mobile className="relative h-full min-h-0 w-full overflow-hidden">
        <motion.nav
          aria-label="Settings"
          inert={open}
          aria-hidden={open || undefined}
          animate={{ x: open && !reducedMotion ? "-20%" : 0 }}
          transition={reducedMotion ? { duration: 0 } : SETTINGS_SLIDE_TRANSITION}
          className="h-full overflow-y-auto overscroll-y-contain px-[10px] pt-[70px] pb-[24px]"
        >
          <h1 className="mb-[16px] px-[14px] text-[40px] font-[500] leading-[40px] text-[var(--primary)]">
            Settings
          </h1>
          {SETTINGS_GROUPS.map((group) => (
            <div key={group.label ?? "general"}>
              {group.label && (
                <h2 className="mt-[14px] mb-[6px] mx-[14px] border-t border-[var(--border)] py-[10px] text-[14px] font-[600] text-[var(--gray)]">
                  {group.label}
                </h2>
              )}
              <div className="flex flex-col gap-[6px]">{group.pages.map(renderLink)}</div>
            </div>
          ))}
        </motion.nav>

        <AnimatePresence
          initial={false}
          onExitComplete={() => {
            if (!open) lastLink.current?.focus({ preventScroll: true });
          }}
        >
          {page && (
            <SettingsSlidePanel key={page.id} label={page.label} focusHeading>
              <header className="flex h-[60px] shrink-0 items-center gap-[10px] border-b border-[var(--border)] px-[16px] py-[2px]">
                <button
                  type="button"
                  onClick={goBack}
                  aria-label={t("settings.goBack", "Go Back")}
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[14px] text-[var(--black)] transition-colors hover:bg-[var(--hover)] active:bg-[var(--focus)]"
                >
                  <ArrowIcon aria-hidden="true" width={28} height={28} />
                </button>
                <h1
                  data-settings-heading
                  tabIndex={-1}
                  className="min-w-0 text-[20px] font-[600] leading-[1.3] text-[var(--primary)] outline-none"
                >
                  {page.label}
                </h1>
              </header>
              <div className="@container flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-[10px] pt-[20px] pb-[24px]">
                {page.content}
              </div>
            </SettingsSlidePanel>
          )}
        </AnimatePresence>
      </div>
    </CompactSettingsContext.Provider>
  );
}
