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

/** Transform that puts canvas point `focus` at the horizontal centre / 45% height of the viewport. */
export function centerOnPoint(focus: MapPoint, scale: number, size: MapSize): ViewportTransform {
  return { x: size.width / 2 - focus.x * scale, y: size.height * 0.45 - focus.y * scale, scale };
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
