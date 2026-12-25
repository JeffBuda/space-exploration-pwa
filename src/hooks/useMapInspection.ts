import { useCallback, useState } from 'react';
import type { StarNode } from '@/engine/mapTypes';

/** Which star the map's telemetry card reads: the one pinned by a click, and the one under the pointer. */
export function useMapInspection(
  nodes: Readonly<Record<string, StarNode>>,
  defaultInspectedId: string | null = null
) {
  const [inspectedId, setInspectedId] = useState<string | null>(defaultInspectedId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const closePeek = useCallback(() => setInspectedId(null), []);
  return {
    inspectedId,
    setInspectedId,
    setHoveredId,
    closePeek,
    inspectedNode: inspectedId ? (nodes[inspectedId] ?? null) : null,
    hoveredNode: hoveredId ? (nodes[hoveredId] ?? null) : null,
  };
}
