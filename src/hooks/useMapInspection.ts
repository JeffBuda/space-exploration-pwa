import { useState } from 'react';
import type { StarNode } from '@/engine/mapTypes';

/** Which star the desktop pointer or keyboard focus is on: the card previews it without picking it. */
export function useMapInspection(nodes: Readonly<Record<string, StarNode>>) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  return {
    setHoveredId,
    hoveredNode: hoveredId ? (nodes[hoveredId] ?? null) : null,
  };
}
