import type { CSSProperties, ReactNode } from "react";
import MshTooltip from "./MshTooltip";

interface ColorSwatchProps {
  label: string;
  /** Left half. Also tints the outline. */
  base: string;
  /** Right half, the darker version. */
  shade: string;
  active: boolean;
  onClick: () => void;
  children?: ReactNode;
}

/** One palette button: the color, its darker version, and an outline in the same color. */
export default function ColorSwatch({
  label,
  base,
  shade,
  active,
  onClick,
  children,
}: ColorSwatchProps) {
  return (
    <MshTooltip label={label} side="bottom">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={active}
        data-active={active}
        style={{ "--swatch": base, "--swatch-shade": shade } as CSSProperties}
        className="color-swatch w-[46px] h-[24px] rounded-[8px] flex items-center justify-center"
      >
        {children}
      </button>
    </MshTooltip>
  );
}
