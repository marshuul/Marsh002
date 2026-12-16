import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

interface ComposerTrayProps {
  visible: boolean;
  children: ReactNode;
  instantExit?: boolean;
}

const TRAY_SPRING = {
  type: "spring",
  stiffness: 330,
  damping: 23,
  mass: 0.9,
} as const;

const trayVariants = {
  enter: { opacity: 0, y: 56 },
  center: { opacity: 1, y: 0, transition: TRAY_SPRING },
  exit: (instant: boolean) =>
    instant
      ? { opacity: 0, transition: { duration: 0 } }
      : {
          opacity: 0,
          y: 40,
          transition: { duration: 0.18, ease: "easeIn" } as const,
        },
};

export default function ComposerTray({
  visible,
  children,
  instantExit = false,
}: ComposerTrayProps) {
  return (
    <div className="relative mx-[20px]">
      <AnimatePresence custom={instantExit}>
        {visible && (
          <motion.div
            variants={trayVariants}
            initial="enter"
            animate="center"
            exit="exit"
            style={{ willChange: "transform, opacity" }}
            className="-mb-[16px] pt-[8px] px-[8px] pb-[25px] rounded-t-[30px] border-t border-x border-[var(--focus)] bg-[var(--solid)] shadow-[0_0_14px_#00000020] overflow-hidden"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
