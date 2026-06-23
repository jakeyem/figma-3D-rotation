export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;

export const clampZoom = (z: number): number =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

// Multiplicative zoom: factor > 1 zooms in, < 1 zooms out. Result is clamped.
export const zoomBy = (current: number, factor: number): number =>
  clampZoom(current * factor);
