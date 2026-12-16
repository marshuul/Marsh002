import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import MobileSettings from "./MobileSettings";
import SettingsMenu from "./SettingsMenu";
import { DEFAULT_SETTINGS_PAGE, settingsPageFromPath } from "./settingsNavigation";
import { useCompactSettings } from "./useCompactSettings";

/** Settings: a menu beside the page, or a list that opens pages when there is little room. */
export default function SettingsView() {
  const { pathname } = useLocation();
  const { compact, viewportRef } = useCompactSettings();
  const page = settingsPageFromPath(pathname) ?? DEFAULT_SETTINGS_PAGE;
  const scrollRef = useRef<HTMLDivElement>(null);

  // Each page starts at the top. The menu stays mounted, so it keeps its focus.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the page changes
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [page.id]);

  return (
    <div ref={viewportRef} className="flex-1 min-h-0 w-full">
      {compact === true && <MobileSettings />}
      {compact === false && (
        <div ref={scrollRef} className="h-full overflow-y-auto">
          <div className="mx-auto w-full max-w-[1200px] flex items-start gap-[40px] px-[40px] pt-[70px] pb-[40px]">
            <SettingsMenu activeId={page.id} />
            <div key={page.id} className="@container flex-1 min-w-0">
              {page.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
