import type { ViewportTransform } from '@/engine/mapTypes';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';

/**
 * What the ship-focus button does on its next tap: `recenter` pans to the ship and keeps the
 * zoom, `orbit` zooms in to the ship's system, `locked` means there is nothing left to do.
 */
export type ShipFocusStep = 'recenter' | 'orbit' | 'locked';

/** Screen px the ship may sit off its centred spot and still count as centred. */
const CENTERED_TOLERANCE_PX = 12;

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
  const offCentre = Math.hypot(current.x - centred.x, current.y - centred.y);
  if (offCentre > CENTERED_TOLERANCE_PX) return 'recenter';
  return parked && current.scale < MAP_ZOOM_TIER_START.deep ? 'orbit' : 'locked';
}
