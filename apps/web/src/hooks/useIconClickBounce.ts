import { useCallback, useState } from "react";

/**
 * The icon click-bounce — the fixed-keyframe scale pop
 * (.icon-bounce-scale, in index.css). It plays identically on every click
 * regardless of hold duration or click speed, because it's a keyframe
 * animation, not a :active/hover transition.
 *
 * Toggling a CSS class alone can't reliably restart an animation that's
 * already mid-flight or already finished on rapid repeat clicks — so this
 * drives a `key` that changes on every trigger() call instead, forcing
 * React to unmount/remount the icon, which always restarts the animation
 * cleanly no matter how fast the icon is clicked again.
 *
 * Usage — call trigger() from wherever the click is actually handled, and
 * apply bounceKey/bounceClassName to the icon itself:
 *
 *   const bounce = useIconClickBounce("play");
 *   <button onClick={() => { doStuff(); bounce.trigger(); }}>
 *     <PlayIcon key={bounce.bounceKey} className={bounce.bounceClassName} />
 *   </button>
 *
 * bounceClassName is a plain string (not merged with anything) so it drops
 * into any existing template-literal className build without clobbering
 * other conditional classes — just splice it in.
 *
 * `prefix` only affects the key's string value (keeps it readable in
 * devtools when a page has several bouncing icons) — it has no other
 * effect, and can be omitted.
 */
export function useIconClickBounce(prefix = "icon") {
  const [tick, setTick] = useState(0);

  const trigger = useCallback(() => setTick((t) => t + 1), []);

  return {
    bounceKey: `${prefix}-${tick}`,
    bounceClassName: "icon-bounce-scale",
    trigger,
  };
}
