import { AnimatePresence, motion } from "motion/react";
import { memo } from "react";

export interface ComposerPlaceholderTip {
  text: string;
  /** Informational tips ("Tip: Shift + Enter…") aren't things to send  -
   *  rendered in the brand blue and skipped by Tab-to-accept. */
  info?: boolean;
}

interface ComposerPlaceholderProps {
  /** Rotating tips, already translated. */
  tips: ComposerPlaceholderTip[];
  /** Index of the tip currently shown  -  owned by the parent so Tab-to-accept
   *  can read the exact same entry without a second source of truth. */
  index: number;
  /** Whether the carousel should be mounted at all  -  false the instant the
   *  textarea has content, so it disappears exactly like a real placeholder
   *  (no fade on the way out). It only fades in on the way back. */
  active: boolean;
}

const TIP_TRANSITION = { duration: 0.6, ease: [0.16, 1, 0.3, 1] } as const;

function ComposerPlaceholder({ tips, index, active }: ComposerPlaceholderProps) {
  if (!active || tips.length === 0) return null;
  const tip = tips[index % tips.length];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 top-0 start-0 flex items-start overflow-hidden py-[5px]"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="relative w-full h-[24px] overflow-hidden"
        style={{ willChange: "opacity" }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={index}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={TIP_TRANSITION}
            style={{ willChange: "transform, opacity" }}
            className={`absolute inset-0 block truncate text-[16px] font-[500] leading-[1.5] ${
              tip.info ? "text-[var(--link-color)]" : "text-[var(--gray)]"
            }`}
          >
            {tip.text}
          </motion.span>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

export default memo(ComposerPlaceholder);
