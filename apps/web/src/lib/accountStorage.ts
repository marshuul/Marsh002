/** Browser state is namespaced per user id. The local app has a single user. */
export type BrowserStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const STORAGE_RESET_EVENT = "marsh002:storage-reset";
export const ACCOUNT_STORAGE_PREFIX = "marsh002:account:v1:";
const revisions = new Map<string, number>();
let activeUid: string | null = null;
const listeners = new Set<(uid: string | null) => void>();

export function accountStoragePrefix(uid: string | null): string {
  return uid === null
    ? "marsh002:guest:v1:"
    : `${ACCOUNT_STORAGE_PREFIX}${encodeURIComponent(uid)}:`;
}

export function getStorageRevision(uid: string | null): number {
  return revisions.get(accountStoragePrefix(uid)) ?? 0;
}

/** Invalidate previously captured writers before clearing, including debounce/unmount flushes. */
export function invalidateAccountStorage(uid: string | null): void {
  revisions.set(accountStoragePrefix(uid), getStorageRevision(uid) + 1);
}

export function createAccountStorage(
  uid: string | null,
  kind: "local" | "session" = "local",
): BrowserStorage {
  const prefix = accountStoragePrefix(uid);
  const revision = getStorageRevision(uid);
  const storage = (): Storage | null => {
    try {
      return typeof window === "undefined"
        ? null
        : kind === "local"
          ? window.localStorage
          : window.sessionStorage;
    } catch {
      return null;
    }
  };
  return {
    getItem(key) {
      if (revision !== getStorageRevision(uid)) return null;
      try {
        return storage()?.getItem(prefix + key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      if (revision !== getStorageRevision(uid)) return;
      try {
        storage()?.setItem(prefix + key, value);
      } catch {
        /* Full or disabled storage must not block studying. */
      }
    },
    removeItem(key) {
      if (revision !== getStorageRevision(uid)) return;
      try {
        storage()?.removeItem(prefix + key);
      } catch {
        /* Storage is optional. */
      }
    },
  };
}

/** Only singleton UI stores use the active scope. Async/component writers capture a storage object instead. */
export function getActiveAccountStorage(): BrowserStorage {
  return createAccountStorage(activeUid);
}
export function getActiveAccountUid(): string | null {
  return activeUid;
}
export function subscribeAccountScope(listener: (uid: string | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function setActiveAccountScope(uid: string | null, force = false): void {
  if (activeUid === uid && !force) return;
  activeUid = uid;
  listeners.forEach((listener) => listener(uid));
}

let deviceRevision = 0;
export function getDeviceStorageRevision(): number {
  return deviceRevision;
}
export function invalidateDeviceStorage(): void {
  deviceRevision += 1;
}
export function createDeviceStorage(): BrowserStorage {
  const revision = deviceRevision;
  return {
    getItem(key) {
      try {
        return typeof window === "undefined" ? null : window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      if (revision !== deviceRevision) return;
      try {
        window.localStorage.setItem(key, value);
      } catch {
        /* Storage is optional. */
      }
    },
    removeItem(key) {
      if (revision !== deviceRevision) return;
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* Storage is optional. */
      }
    },
  };
}
