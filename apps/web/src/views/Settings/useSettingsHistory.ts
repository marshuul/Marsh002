import { useCallback, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { settingsHref, settingsPageFromPath } from "./settingsNavigation";

const HISTORY_KEY = "__marsh002Settings";
const MENU_HREF = "/settings";

function stateRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/** Small screens: the menu and each page are separate history entries, so Back always works. */
export function useSettingsHistory() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = stateRecord(location.state);
  const opened = state[HISTORY_KEY] === true;
  const page = settingsPageFromPath(location.pathname);
  const initialized = useRef(new Set<string>());

  useLayoutEffect(() => {
    if (!page || opened || initialized.current.has(location.key)) return;
    initialized.current.add(location.key);
    // A direct link still has the settings menu underneath its first panel.
    navigate(MENU_HREF, { replace: true });
    navigate(location.pathname, { state: { ...state, [HISTORY_KEY]: true } });
  }, [location.key, location.pathname, navigate, page, opened, state]);

  const openPage = useCallback(
    (id: string) => navigate(settingsHref(id), { state: { [HISTORY_KEY]: true } }),
    [navigate],
  );
  const goBack = useCallback(() => {
    if (page) navigate(-1);
  }, [navigate, page]);
  return { page, openPage, goBack };
}
