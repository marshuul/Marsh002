import { AnimatePresence } from "motion/react";
import { memo, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { isDocumentRtl } from "../../lib/direction";
import { candybar } from "./candybarStore";
import { MshCandybar } from "./MshCandybar";

/**
 * Renders the candybar stack. Mount exactly once near the root of the app, then call
 * `candybar.show({ message })` from anywhere. Escape dismisses all bars.
 */
function MshCandybarHostImpl() {
  const items = useSyncExternalStore(
    candybar.subscribe,
    candybar.getSnapshot,
    candybar.getSnapshot,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") candybar.clear();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      dir={isDocumentRtl() ? "rtl" : "ltr"}
      className="pointer-events-none fixed end-5 bottom-[calc(20px+env(safe-area-inset-bottom,0px))] z-[10060] flex flex-col items-end justify-end gap-3 max-[500px]:start-5 max-[500px]:items-center"
    >
      <AnimatePresence mode="popLayout">
        {items.map((item) => (
          <MshCandybar key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

export const MshCandybarHost = memo(MshCandybarHostImpl);
