const STORAGE_KEY = "agent-external-link-skip-confirm";

export function shouldSkipExternalLinkConfirm(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSkipExternalLinkConfirm(skip: boolean): void {
  try {
    if (skip) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* localStorage unavailable */
  }
}
