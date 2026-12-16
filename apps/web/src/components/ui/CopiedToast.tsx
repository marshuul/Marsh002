import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { CopyToast } from "../../hooks/useLongPressCopy";
import { useTranslation } from "../../lib/i18n";

interface CopiedToastProps {
  toast: CopyToast | null;
  onDone: () => void;
}

const VISIBLE_MS = 1100;

export default function CopiedToast({ toast, onDone }: CopiedToastProps) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDone, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast, onDone]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            left: toast.x + 14,
            top: toast.y - 44,
            pointerEvents: "none",
            zIndex: 10002,
          }}
        >
          <motion.div
            key={toast.key}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
            className="px-[8px] py-[2px] rounded-[10px] bg-[var(--color)] text-[var(--solid)] text-[14px] font-[500] whitespace-nowrap shadow-lg"
          >
            {t("common.copied", "Copied")}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
