import type { ReactElement } from "react";
import { cloneElement, useEffect, useRef, useState } from "react";

interface IconSwitchProps {
  /** Which icon to show. Flipping this replays the bounce automatically. */
  active: boolean;
  /** Icon shown when `active` is true (e.g. a checkmark after copying). */
  onIcon: ReactElement<{ className?: string }>;
  /** Icon shown when `active` is false (e.g. the default copy icon). */
  offIcon: ReactElement<{ className?: string }>;
}

/**
 * The icon-switch animation — swaps between two icons (Copy -> Check,
 * etc.) with the same scale-pop bounce used across the app (.icon-bounce-scale,
 * see useIconClickBounce and src/styles/click-effect.css), but self-triggered:
 * it watches `active` and replays the bounce on every flip, so call sites
 * don't need to own a tick/key themselves — just pass the two icon states.
 *
 * Usage:
 *   <IconSwitch
 *     active={copied}
 *     onIcon={<Check size={18} />}
 *     offIcon={<CopyIcon width={18} height={18} />}
 *   />
 */
export default function IconSwitch({ active, onIcon, offIcon }: IconSwitchProps) {
  const [tick, setTick] = useState(0);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setTick((t) => t + 1);
  }, [active]);

  const icon = active ? onIcon : offIcon;
  const className = [icon.props.className, "icon-bounce-scale"].filter(Boolean).join(" ");

  return cloneElement(icon, {
    key: `icon-switch-${tick}`,
    className,
  });
}
