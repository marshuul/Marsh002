import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { type ReactNode, useRef } from "react";

export const SETTINGS_SLIDE_TRANSITION = {
  duration: 0.32,
  ease: [0.22, 1, 0.36, 1],
} as const;

interface SettingsSlidePanelProps {
  children: ReactNode;
  label: string;
  focusHeading?: boolean;
}

export default function SettingsSlidePanel({
  children,
  label,
  focusHeading = false,
}: SettingsSlidePanelProps) {
  const present = useIsPresent();
  const reducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLElement>(null);
  const offscreen = "100%";

  return (
    <motion.section
      ref={panelRef}
      aria-label={label}
      aria-hidden={!present || undefined}
      inert={!present}
      initial={{ x: reducedMotion ? 0 : offscreen }}
      animate={{ x: 0 }}
      exit={{ x: reducedMotion ? 0 : offscreen }}
      transition={reducedMotion ? { duration: 0 } : SETTINGS_SLIDE_TRANSITION}
      onAnimationComplete={() => {
        const panel = panelRef.current;
        if (present && focusHeading && panel && !panel.contains(document.activeElement)) {
          panel
            .querySelector<HTMLElement>("[data-settings-heading]")
            ?.focus({ preventScroll: true });
        }
      }}
      className="@container absolute inset-0 z-30 flex min-h-0 flex-col bg-[var(--white)]"
    >
      {children}
    </motion.section>
  );
}
