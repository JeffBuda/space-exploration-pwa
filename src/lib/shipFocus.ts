import type { ViewportTransform } from '@/engine/mapTypes';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';

/**
 * What the ship-focus button does on its next tap: `recenter` pans to the ship and keeps the
 * zoom, `orbit` zooms in to the ship's system, `locked` means there is nothing left to do.
 */
export type ShipFocusStep = 'recenter' | 'orbit' | 'locked';

/** Screen px the ship may sit off its centred spot and still count as centred. */
const CENTERED_TOLERANCE_PX = 12;

interface MapPoint {
  readonly x: number;
  readonly y: number;
}

interface MapSize {
  readonly width: number;
  readonly height: number;
}

/** Where the map frames what it centres on: a little above the middle, clear of the sheets that open from below. */
const FOCAL_HEIGHT_FRACTION = 0.45;

/**
 * The screen point a centred ship sits on. The zoom controls pivot on it, so zooming never moves
 * a ship that is centred.
 */
export function focalPoint(size: MapSize): MapPoint {
  return { x: size.width / 2, y: size.height * FOCAL_HEIGHT_FRACTION };
}

/** Transform that puts canvas point `focus` on the viewport's focal point. */
export function centerOnPoint(focus: MapPoint, scale: number, size: MapSize): ViewportTransform {
  const at = focalPoint(size);
  return { x: at.x - focus.x * scale, y: at.y - focus.y * scale, scale };
}

/** True when `current` already sits on `centred` (the transform that would centre the ship), give or take a few px. */
export function isCentred(current: ViewportTransform, centred: ViewportTransform): boolean {
  return Math.hypot(current.x - centred.x, current.y - centred.y) <= CENTERED_TOLERANCE_PX;
}

/**
 * The next step toward the ship: centre it first, then (only while it is parked at a system,
 * since there is nothing to see around a ship mid-lane) zoom in to the system orbit view.
 * `centred` is the transform that would put the ship on its centred spot at the current zoom,
 * or null when the ship has no position.
 */
export function shipFocusStepFor(
  current: ViewportTransform,
  centred: ViewportTransform | null,
  parked: boolean
): ShipFocusStep {
  if (centred === null) return 'locked';
  if (!isCentred(current, centred)) return 'recenter';
  return parked && current.scale < MAP_ZOOM_TIER_START.deep ? 'orbit' : 'locked';
}
