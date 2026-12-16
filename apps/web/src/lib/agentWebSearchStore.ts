import { type BrowserStorage, STORAGE_RESET_EVENT } from "./accountStorage";

export const AGENT_WEB_SEARCH_STORAGE_KEY = "agent-web-search-enabled";
const listeners = new Set<() => void>();

/** Shares the existing account-scoped preference across all mounted chat views. */
export function createAgentWebSearchStore(storage: BrowserStorage) {
  return {
    getSnapshot: (): boolean => storage.getItem(AGENT_WEB_SEARCH_STORAGE_KEY) === "true",
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      window.addEventListener("storage", listener);
      window.addEventListener(STORAGE_RESET_EVENT, listener);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", listener);
        window.removeEventListener(STORAGE_RESET_EVENT, listener);
      };
    },
    setEnabled(enabled: boolean): void {
      storage.setItem(AGENT_WEB_SEARCH_STORAGE_KEY, String(enabled));
      // Native storage events only fire in other tabs.
      listeners.forEach((listener) => listener());
    },
  };
}
