const STORAGE_KEY = "agent-file-charge-skip-confirm";

export function shouldSkipFileChargeConfirm(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSkipFileChargeConfirm(skip: boolean): void {
  try {
    if (skip) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* localStorage unavailable */
  }
}
