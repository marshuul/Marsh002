import { useSyncExternalStore } from "react";
import { isTouchDeviceSync, subscribeTouchDevice } from "../lib/touchDevice";

export function useTouchScreen(): boolean {
  return useSyncExternalStore(subscribeTouchDevice, isTouchDeviceSync, () => false);
}
