export interface ToggleDimensions {
  width: number;
  height: number;
  thumbWidth: number;
  inset: number;
  radius: number;
}

export const DEFAULT_TOGGLE_DIMENSIONS: Readonly<ToggleDimensions> = {
  width: 48,
  height: 28,
  thumbWidth: 24,
  inset: 4,
  radius: 10,
};

export interface ToggleViewport {
  pixelRatio: number;
  offsetLeft: number;
  offsetTop: number;
}

export interface ToggleGeometry {
  trackLeft: number;
  trackTop: number;
  trackWidth: number;
  trackHeight: number;
  insetX: number;
  insetY: number;
  thumbWidth: number;
  thumbHeight: number;
  checkedStart: number;
  trackRadius: string;
  thumbRadius: string;
}

/**
 * Snap the track first, then derive the thumb from the same physical pixels.
 * Independent rounding of the thumb's height/center would reintroduce the
 * one-pixel top/bottom imbalance at fractional zoom and device pixel ratios.
 */
export function calculateToggleGeometry(
  rect: Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">,
  dimensions: ToggleDimensions,
  viewport: ToggleViewport,
): ToggleGeometry {
  const scaleX = rect.width / dimensions.width;
  const scaleY = rect.height / dimensions.height;
  const unitX = viewport.pixelRatio * scaleX;
  const unitY = viewport.pixelRatio * scaleY;
  const originX = (rect.left - viewport.offsetLeft) * viewport.pixelRatio;
  const originY = (rect.top - viewport.offsetTop) * viewport.pixelRatio;
  const left = Math.round(originX);
  const top = Math.round(originY);
  const width = Math.max(1, Math.round(originX + rect.width * viewport.pixelRatio) - left);
  const height = Math.max(1, Math.round(originY + rect.height * viewport.pixelRatio) - top);
  const insetX = Math.max(
    0,
    Math.min(Math.round(dimensions.inset * unitX), Math.floor((width - 1) / 2)),
  );
  const insetY = Math.max(
    0,
    Math.min(Math.round(dimensions.inset * unitY), Math.floor((height - 1) / 2)),
  );
  const thumbWidth = Math.max(
    1,
    Math.min(Math.round(dimensions.thumbWidth * unitX), width - 2 * insetX),
  );
  const thumbHeight = height - 2 * insetY;
  const radiusX = Math.max(0, Math.min(Math.round(dimensions.radius * unitX), width / 2));
  const radiusY = Math.max(0, Math.min(Math.round(dimensions.radius * unitY), height / 2));
  const thumbRadiusX = Math.min(Math.max(0, radiusX - insetX), thumbWidth / 2);
  const thumbRadiusY = Math.min(Math.max(0, radiusY - insetY), thumbHeight / 2);

  return {
    trackLeft: (left - originX) / unitX,
    trackTop: (top - originY) / unitY,
    trackWidth: width / unitX,
    trackHeight: height / unitY,
    insetX: insetX / unitX,
    insetY: insetY / unitY,
    thumbWidth: thumbWidth / unitX,
    thumbHeight: thumbHeight / unitY,
    checkedStart: (width - insetX - thumbWidth) / unitX,
    trackRadius: `${radiusX / unitX}px / ${radiusY / unitY}px`,
    thumbRadius: `${thumbRadiusX / unitX}px / ${thumbRadiusY / unitY}px`,
  };
}
