import { useSyncExternalStore } from "react";
import { isTouchDevice, subscribeTouchDevice } from "../lib/touchDevice";

/** Whether the user is on a touch device (see `lib/touchDevice`). */
export function useTouchScreen(): boolean {
  return useSyncExternalStore(subscribeTouchDevice, isTouchDevice, () => false);
}
