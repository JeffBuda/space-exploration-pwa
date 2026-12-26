import { useState, type Dispatch, type SetStateAction } from 'react';
import type { ViewportTransform } from '@/engine/mapTypes';
import { centerOnPoint, isCentred } from '@/lib/shipFocus';

interface ShipPoint {
  readonly x: number;
  readonly y: number;
}

interface VisibleSize {
  readonly width: number;
  readonly height: number;
}

/**
 * When the visible map changes size (a dock row appears, the phone turns), a ship that sat on its
 * centred spot moves back to the new centred spot, so the ship button does not wake up for a
 * layout shift. A view the player panned away stays where it is. Adjusted during render, like
 * the other reframing in the viewport hook, so the map never shows a frame off centre.
 */
export function useKeepShipCentred(
  transform: ViewportTransform,
  shipPoint: ShipPoint | null,
  visibleSize: VisibleSize,
  setTransform: Dispatch<SetStateAction<ViewportTransform>>
): void {
  const [seenSize, setSeenSize] = useState(visibleSize);
  if (seenSize === visibleSize) return;
  setSeenSize(visibleSize);
  if (!shipPoint) return;
  const wasCentred = isCentred(transform, centerOnPoint(shipPoint, transform.scale, seenSize));
  if (wasCentred) setTransform(centerOnPoint(shipPoint, transform.scale, visibleSize));
}
