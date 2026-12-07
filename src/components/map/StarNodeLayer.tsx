import { lyToCanvasPx } from '@/engine/constants';
import { cn } from '@/lib/utils';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import { StarCoreCircle } from './StarCoreCircle';
import { StarNodeLabel } from './StarNodeLabel';
import { StarStatusRings } from './StarStatusRings';

export interface StarNodeLayerProps {
  nodes: readonly StarNode[];
  currentLocationId: string;
  activeRoute: readonly string[];
  inspectedNodeId: string | null;
  showLabels: boolean;
  hitSlopSize: number;
  onNodeTap: (nodeId: string) => void;
  /** Ship mid-lane (moving), or null when parked at `currentLocationId`. */
  activeTransit: ActiveTransitVisual | null;
}

export function StarNodeLayer({
  nodes,
  currentLocationId,
  activeRoute,
  inspectedNodeId,
  showLabels,
  hitSlopSize,
  onNodeTap,
  activeTransit,
}: StarNodeLayerProps) {
  const handleClick = (nodeId: string) => (event: ReactMouseEvent<SVGGElement>) => {
    event.stopPropagation();
    onNodeTap(nodeId);
  };

  return (
    <>
      {nodes.map((node) => {
        const isDeparted = activeTransit?.fromNodeId === node.id;
        // While flying, the TransitMarker is the ship; no system is "current".
        const isCurrent = node.id === currentLocationId && activeTransit === null;
        const isSelected = activeRoute.includes(node.id);
        const isInspected = node.id === inspectedNodeId;
        return (
          <g
            key={node.id}
            transform={`translate(${lyToCanvasPx(node.x)}, ${lyToCanvasPx(node.y)})`}
            onClick={handleClick(node.id)}
            className={cn(
              'cursor-pointer touch-none',
              showLabels && isCurrent ? 'pointer-events-auto' : undefined
            )}
            role="button"
            aria-label={`${node.name}${isCurrent ? ' (Current Location)' : ''}${isDeparted ? ' (Departed)' : ''}`}
          >
            {/* Counter-scaled >=44x44px invisible iOS thumb hitbox */}
            <rect
              x={-hitSlopSize / 2}
              y={-hitSlopSize / 2}
              width={hitSlopSize}
              height={hitSlopSize}
              fill="transparent"
            />

            <StarStatusRings
              node={node}
              isCurrent={isCurrent}
              isInspected={isInspected}
              isDeparted={isDeparted}
            />
            <StarCoreCircle node={node} isCurrent={isCurrent} isSelected={isSelected} />
            {showLabels ? (
              <StarNodeLabel node={node} isCurrent={isCurrent} isSelected={isSelected} />
            ) : null}
          </g>
        );
      })}
    </>
  );
}
