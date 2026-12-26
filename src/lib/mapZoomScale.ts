import { GAME_CONSTANTS } from '@/engine/constants';

/** One decimal, or enough places that a far-out zoom never reads as 0.0x. */
export function formatZoom(scale: number): string {
  if (scale >= 0.1) return scale.toFixed(1);
  return scale >= 0.01 ? scale.toFixed(2) : scale.toFixed(4);
}

/**
 * The zoom spans several decades (0.01x to 10x), so the slider runs along its logarithm: every
 * stretch of track multiplies the zoom by the same factor.
 */
function logSpan(minZoom: number, maxZoom: number): number {
  return Math.log(maxZoom / minZoom);
}

/** Where `zoom` sits on the slider: 0 at the widest view, 1 at the closest. */
export function zoomToFraction(
  zoom: number,
  minZoom: number,
  maxZoom: number = GAME_CONSTANTS.MAX_MAP_ZOOM
): number {
  const span = logSpan(minZoom, maxZoom);
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, Math.log(zoom / minZoom) / span));
}

/** The zoom at `fraction` of the slider; the inverse of `zoomToFraction`. */
export function fractionToZoom(
  fraction: number,
  minZoom: number,
  maxZoom: number = GAME_CONSTANTS.MAX_MAP_ZOOM
): number {
  return minZoom * Math.exp(Math.min(1, Math.max(0, fraction)) * logSpan(minZoom, maxZoom));
}

/** The slider distance of one `MAP_ZOOM_STEP`: an arrow press zooms by exactly that factor. */
export function zoomKeyStep(
  minZoom: number,
  maxZoom: number = GAME_CONSTANTS.MAX_MAP_ZOOM
): number {
  const span = logSpan(minZoom, maxZoom);
  return span > 0 ? Math.log(GAME_CONSTANTS.MAP_ZOOM_STEP) / span : 1;
}
