export const CANDY_OPEN_TRANSITION = {
  type: "spring",
  duration: 0.42,
  bounce: 0.32,
} as const;

export const CANDY_CLOSE_TRANSITION = {
  type: "spring",
  duration: 0.26,
  bounce: 0.15,
} as const;

/** Repositioning when a bar leaves and the rest shift into its place.
 *  Deliberately a quick, bounce-free tween — this should read as the stack
 *  moving in lockstep with the exiting bar's own fade, not settling into
 *  place afterwards. */
export const CANDY_STACK_TRANSITION = {
  type: "tween",
  duration: 0.14,
  ease: "easeOut",
} as const;

/** Drag offset (px) past which a swipe counts as a dismissal. */
export const SWIPE_OFFSET_THRESHOLD = 80;
/** Drag velocity (px/s) past which a fast flick counts as a dismissal even
 *  under the offset threshold. */
export const SWIPE_VELOCITY_THRESHOLD = 500;
/** How far off-screen a dismissed bar animates before unmounting. */
export const SWIPE_EXIT_DISTANCE = 420;
/** Hard cap (px) on how far the bar can be dragged from either side. */
export const MAX_DRAG_DISTANCE = 160;
/** Opacity the bar fades to once dragged all the way to MAX_DRAG_DISTANCE. */
export const DRAG_MIN_OPACITY = 0.15;
/** Drag offset (px) at which the fade already reaches DRAG_MIN_OPACITY,
 *  kept below MAX_DRAG_DISTANCE so the fade finishes before the drag does. */
export const DRAG_FADE_DISTANCE = MAX_DRAG_DISTANCE * 0.7;
