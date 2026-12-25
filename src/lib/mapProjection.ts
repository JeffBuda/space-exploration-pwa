import { GAME_CONSTANTS } from '@/engine/constants';
import type { ViewportTransform } from '@/engine/mapTypes';

/** A 2D point (canvas px or screen px, depending on context). */
export interface MapPoint {
  x: number;
  y: number;
}

/**
 * Screen-space projection of the Star Map. Zoom changes where stars sit (spatial
 * separation), never how big their glyphs are: callers project canvas-px positions to
 * screen px and draw text, rings and strokes at their natural pixel size, multiplied
 * only by the clamped `glyphScale`.
 */
export interface MapProjection {
  /** Canvas px -> screen px (pan + zoom). */
  readonly project: (point: MapPoint) => MapPoint;
  /** Clamped size multiplier for glyphs (labels, markers, rings). */
  readonly glyphScale: number;
}

/** Clamp a zoom factor to the supported map zoom range; `minZoom` lowers the floor for a vast chart. */
export function clampZoom(zoom: number, minZoom: number = GAME_CONSTANTS.MIN_MAP_ZOOM): number {
  return Math.min(Math.max(zoom, minZoom), GAME_CONSTANTS.MAX_MAP_ZOOM);
}

/** Glyph size multiplier for a zoom: tracks zoom only inside a narrow, legible band. */
export function glyphScaleFor(zoom: number): number {
  return Math.min(
    Math.max(zoom, GAME_CONSTANTS.MAP_GLYPH_MIN_SCALE),
    GAME_CONSTANTS.MAP_GLYPH_MAX_SCALE
  );
}

export function createProjection(transform: ViewportTransform): MapProjection {
  return {
    project: (point) => ({
      x: transform.x + point.x * transform.scale,
      y: transform.y + point.y * transform.scale,
    }),
    glyphScale: glyphScaleFor(transform.scale),
  };
}

/** Un-zoomed, un-panned projection: canvas px are screen px, glyphs at natural size. */
export const IDENTITY_PROJECTION: MapProjection = createProjection({ x: 0, y: 0, scale: 1 });

/**
 * Zoom to `nextScale` (clamped to `minZoom`..max) keeping the screen point `anchor` fixed, so the
 * stars under a cursor, pinch midpoint or viewport centre spread apart around it instead of
 * drifting off-screen.
 */
export function zoomAround(
  transform: ViewportTransform,
  nextScale: number,
  anchor: MapPoint,
  minZoom: number = GAME_CONSTANTS.MIN_MAP_ZOOM
): ViewportTransform {
  const scale = clampZoom(nextScale, minZoom);
  const ratio = scale / transform.scale;
  return {
    scale,
    x: anchor.x - (anchor.x - transform.x) * ratio,
    y: anchor.y - (anchor.y - transform.y) * ratio,
  };
}
