import { type AriaAttributes, type CSSProperties, memo, useRef } from "react";
import { useToggleGeometry } from "../../hooks/useToggleGeometry";
import { useToggleInteraction } from "../../hooks/useToggleInteraction";
import { DEFAULT_TOGGLE_DIMENSIONS, type ToggleDimensions } from "../../lib/toggleGeometry";
import { cn } from "../../lib/utils";

export interface ToggleColors {
  offTrack: string;
  onTrack: string;
  offThumb: string;
  onThumb: string;
}

export interface ToggleProps extends AriaAttributes {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** CSS pixels before browser zoom or ancestor transforms. */
  dimensions?: Partial<ToggleDimensions>;
  colors?: Partial<ToggleColors>;
}

type ToggleStyle = CSSProperties & Record<`--toggle-${string}`, string>;

function Toggle({
  checked,
  onCheckedChange,
  disabled = false,
  id,
  className,
  dimensions,
  colors,
  ...aria
}: ToggleProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const geometryChangeRef = useRef<(() => void) | null>(null);
  const geometry = { ...DEFAULT_TOGGLE_DIMENSIONS, ...dimensions };
  const layoutRef = useToggleGeometry(ref, geometry, className, geometryChangeRef);
  const interaction = useToggleInteraction({
    buttonRef: ref,
    thumbRef,
    layoutRef,
    geometryChangeRef,
    checked,
    disabled,
    onCheckedChange,
  });
  const style: ToggleStyle = {
    "--toggle-width": `${geometry.width}px`,
    "--toggle-height": `${geometry.height}px`,
    "--toggle-inset": `${geometry.inset}px`,
    "--toggle-base-thumb-width": `${geometry.thumbWidth}px`,
    "--toggle-base-radius": `${geometry.radius}px`,
    "--toggle-travel":
      "calc(var(--toggle-checked-start,calc(var(--toggle-width) - var(--toggle-inset) - var(--toggle-base-thumb-width))) - var(--toggle-inset-x,var(--toggle-inset)))",
    "--toggle-offset": checked ? "var(--toggle-travel)" : "0px",
    "--toggle-off-track": colors?.offTrack ?? "var(--shiny)",
    "--toggle-on-track": colors?.onTrack ?? "var(--color)",
    "--toggle-off-thumb": colors?.offThumb ?? "#fff",
    "--toggle-on-thumb": colors?.onThumb ?? "#fff",
  };

  return (
    <button
      {...aria}
      ref={ref}
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      {...interaction}
      style={style}
      className={cn(
        "relative inline-block h-[var(--toggle-height)] w-[var(--toggle-width)] shrink-0 cursor-grab select-none align-middle rounded-[var(--toggle-base-radius)] border-0 bg-transparent p-0 leading-none [touch-action:pan-y_pinch-zoom] data-[dragging=true]:cursor-grabbing disabled:touch-auto disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        data-toggle-track=""
        className={cn(
          "pointer-events-none absolute left-[var(--toggle-track-left,0px)] top-[var(--toggle-track-top,0px)] block h-[var(--toggle-track-height,var(--toggle-height))] w-[var(--toggle-track-width,var(--toggle-width))] rounded-[var(--toggle-track-radius,var(--toggle-base-radius))] border-0 p-0 transition-colors duration-150 motion-reduce:transition-none",
          checked ? "bg-[var(--toggle-on-track)]" : "bg-[var(--toggle-off-track)]",
        )}
      >
        <span
          ref={thumbRef}
          data-toggle-thumb=""
          className={cn(
            "absolute start-[var(--toggle-inset-x,var(--toggle-inset))] top-[var(--toggle-inset-y,var(--toggle-inset))] block h-[var(--toggle-thumb-height,calc(var(--toggle-height)-2*var(--toggle-inset)))] w-[var(--toggle-thumb-width,var(--toggle-base-thumb-width))] rounded-[var(--toggle-thumb-radius,calc(var(--toggle-base-radius)-var(--toggle-inset)))] border-0 p-0 shadow-[0_0_3px_rgba(0,0,0,0.18)] [--toggle-direction:1] [&:dir(rtl)]:[--toggle-direction:-1] [transform:translateX(calc(var(--toggle-offset)*var(--toggle-direction)))] transition-colors duration-150 motion-reduce:transition-none",
            checked ? "bg-[var(--toggle-on-thumb)]" : "bg-[var(--toggle-off-thumb)]",
          )}
        />
      </span>
    </button>
  );
}

export default memo(Toggle);
