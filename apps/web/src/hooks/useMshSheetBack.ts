import { useLayoutEffect, useRef } from "react";
import { registerBottomSheetHistory } from "../lib/bottomSheetHistory";

/** Browser, hardware and system-gesture Back all dismiss the topmost sheet. */
export function useMshSheetBack(isOpen: boolean, onClose: () => void, dismissible = true): void {
  const latest = useRef({ onClose, dismissible });
  latest.current = { onClose, dismissible };

  useLayoutEffect(() => {
    if (!isOpen) return;
    return registerBottomSheetHistory({
      onClose: () => latest.current.onClose(),
      isDismissible: () => latest.current.dismissible,
    });
  }, [isOpen]);
}
