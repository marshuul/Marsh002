import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import type { PastedContent } from "../../../../types/agent";
import { resolvePasteTitles } from "../lib/pasteDetection";
import PastedContentBlock from "./PastedContentBlock";

interface PastedContentRowProps {
  items: PastedContent[];
  variant: "pending" | "sent" | "stash";
  onOpen: (id: string) => void;
  onRemove?: (id: string) => void;
  onDownload?: (item: PastedContent) => void;

  icon?: React.ReactNode;
  subtitle?: React.ReactNode;
  removeAriaLabel?: string;
}

const ITEM_SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 30,
  mass: 0.7,
} as const;

const ITEM_EXIT = {
  opacity: 0,
  scale: 0.9,
  transition: { duration: 0.15, ease: "easeIn" },
} as const;

export default function PastedContentRow({
  items,
  variant,
  onOpen,
  onRemove,
  onDownload,
  icon,
  subtitle,
  removeAriaLabel,
}: PastedContentRowProps) {
  const titles = useMemo(() => resolvePasteTitles(items), [items]);

  return (
    <AnimatePresence>
      {items.map((item) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={ITEM_EXIT}
          transition={ITEM_SPRING}
          className="shrink-0"
        >
          <PastedContentBlock
            data={item}
            variant={variant}
            title={titles.get(item.id)}
            icon={icon}
            subtitle={subtitle}
            removeAriaLabel={removeAriaLabel}
            onOpen={() => onOpen(item.id)}
            onRemove={variant !== "sent" ? () => onRemove?.(item.id) : undefined}
            onDownload={variant === "sent" ? () => onDownload?.(item) : undefined}
          />
        </motion.div>
      ))}
    </AnimatePresence>
  );
}
