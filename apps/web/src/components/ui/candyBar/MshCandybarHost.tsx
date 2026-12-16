import { AnimatePresence } from "motion/react";
import { memo, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { agentCandyAnchorStore } from "./agentCandyAnchor";
import { candyBarState } from "./candyBarState";
import MshCandybar from "./MshCandybar";

const MARGIN = 20;

function MshCandybarHost() {
  const items = useSyncExternalStore(
    candyBarState.subscribe,
    candyBarState.getSnapshot,
    candyBarState.getSnapshot,
  );
  const [rtl, setRtl] = useState(false);
  const agentAnchor = useSyncExternalStore(
    agentCandyAnchorStore.subscribe,
    agentCandyAnchorStore.getSnapshot,
    () => null,
  );

  useEffect(() => {
    const recompute = () => {
      setRtl(document.documentElement.getAttribute("dir") === "rtl");
    };
    recompute();
    window.addEventListener("resize", recompute);
    window.addEventListener("orientationchange", recompute);
    return () => {
      window.removeEventListener("resize", recompute);
      window.removeEventListener("orientationchange", recompute);
    };
  }, []);

  useEffect(() => {
    if (agentAnchor) {
      agentAnchor.setAttribute("dir", rtl ? "rtl" : "ltr");
    }
  }, [agentAnchor, rtl]);

  useEffect(() => {
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") candyBarState.clear();
    };
    document.addEventListener("keydown", dismissOnEscape);
    return () => document.removeEventListener("keydown", dismissOnEscape);
  }, []);

  if (typeof document === "undefined") return null;

  const stack = (
    <AnimatePresence mode="popLayout">
      {items.map((item) => (
        <MshCandybar key={item.id} item={item} />
      ))}
    </AnimatePresence>
  );

  if (agentAnchor) {
    return createPortal(stack, agentAnchor);
  }

  return createPortal(
    <div
      dir={rtl ? "rtl" : "ltr"}
      className="fixed z-[10060] flex flex-col justify-start items-center gap-[12px] pointer-events-none start-[20px] end-[20px]"
      style={{ top: `calc(${MARGIN}px + env(safe-area-inset-top, 0px))` }}
    >
      {stack}
    </div>,
    document.body,
  );
}

export default memo(MshCandybarHost);
