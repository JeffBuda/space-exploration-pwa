import { useState } from 'react';
import type { CanvasPoint, MapFocusRequest } from '@/lib/probeMapPoint';

/**
 * Runs `apply` once for each new request to centre the map on a point. A request already served
 * when the map mounts is ignored. Adjusted during render, so the view moves in the same frame
 * that shows what it was asked to find.
 */
export function useMapFocusRequest(
  request: MapFocusRequest | null | undefined,
  apply: (point: CanvasPoint) => void
): void {
  const [seenId, setSeenId] = useState(request?.id ?? 0);
  if (request && request.id !== seenId) {
    setSeenId(request.id);
    apply(request.point);
  }
}
