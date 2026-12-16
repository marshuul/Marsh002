import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createDeviceStorage, getDeviceStorageRevision } from "../lib/accountStorage";
import { useAccountStorage } from "./useAccountStorage";

interface PersistedStateOptions<T> {
  scope?: "device" | "account";
  /** SSR cookie defaults can differ from the value wanted after a manual reset. */
  resetValue?: T;
}

/** Hydrates before paint and debounces writes, with owner-bound unmount flushing. */
export function usePersistedState<T>(
  key: string,
  defaultValue: T,
  options?: PersistedStateOptions<T>,
) {
  const accountStorage = useAccountStorage();
  const deviceStorage = useMemo(createDeviceStorage, []);
  const storage = options?.scope === "account" ? accountStorage : deviceStorage;
  const initialValue =
    options?.scope !== "account" && getDeviceStorageRevision() > 0
      ? (options?.resetValue ?? defaultValue)
      : defaultValue;
  const [state, setState] = useState<T>(initialValue);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<T | undefined>(undefined);

  useLayoutEffect(() => {
    try {
      const raw = storage.getItem(key);
      if (raw !== null) setState(JSON.parse(raw) as T);
    } catch {
      /* Malformed or unavailable storage falls back to the default. */
    }
  }, [key, storage]);

  useLayoutEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pendingRef.current !== undefined)
        storage.setItem(key, JSON.stringify(pendingRef.current));
    },
    [key, storage],
  );

  const set = useCallback(
    (value: T | ((prev: T) => T)) => {
      setState((prev) => {
        const next = typeof value === "function" ? (value as (p: T) => T)(prev) : value;
        pendingRef.current = next;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          storage.setItem(key, JSON.stringify(next));
          pendingRef.current = undefined;
        }, 400);
        return next;
      });
    },
    [key, storage],
  );

  return [state, set] as const;
}
