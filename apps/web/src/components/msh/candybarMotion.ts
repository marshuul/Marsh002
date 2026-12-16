/** Spring used when a bar appears. */
export const OPEN_TRANSITION = { type: "spring", duration: 0.42, bounce: 0.32 } as const;

/** Spring used when a bar leaves. */
export const CLOSE_TRANSITION = { type: "spring", duration: 0.26, bounce: 0.15 } as const;

/**
 * Repositioning when a bar leaves and the others shift into its place. A quick, bounce-free
 * tween so the stack reads as moving in step with the exiting bar's fade.
 */
export const STACK_TRANSITION = { type: "tween", duration: 0.14, ease: "easeOut" } as const;

/** Drag offset (px) past which a swipe counts as a dismissal. */
export const SWIPE_OFFSET_THRESHOLD = 80;
/** Drag velocity (px/s) past which a quick flick dismisses even under the offset threshold. */
export const SWIPE_VELOCITY_THRESHOLD = 500;
/** How far off-screen a dismissed bar animates before unmounting. */
export const SWIPE_EXIT_DISTANCE = 420;
/** Hard cap (px) on how far a bar can be dragged from either side. */
export const MAX_DRAG_DISTANCE = 160;
/** Opacity a bar fades to when dragged to the full distance. */
export const DRAG_MIN_OPACITY = 0.15;
/** Drag offset (px) at which the fade already reaches its minimum. */
export const DRAG_FADE_DISTANCE = MAX_DRAG_DISTANCE * 0.7;
