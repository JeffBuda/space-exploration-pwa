import { lyToCanvasPx } from '@/engine/constants';
import { cn } from '@/lib/utils';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { StarNode } from '@/engine/mapTypes';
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
  transitMarkerActive: boolean;
}

export function StarNodeLayer({
  nodes,
  currentLocationId,
  activeRoute,
  inspectedNodeId,
  showLabels,
  hitSlopSize,
  onNodeTap,
  transitMarkerActive,
}: StarNodeLayerProps) {
  const handleClick = (nodeId: string) => (event: ReactMouseEvent<SVGGElement>) => {
    event.stopPropagation();
    onNodeTap(nodeId);
  };

  return (
    <>
      {nodes.map((node) => {
        const isCurrent = node.id === currentLocationId;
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
            aria-label={`${node.name}${isCurrent ? ' (Current Location)' : ''}`}
          >
            {/* Counter-scaled >=44x44px invisible iOS thumb hitbox */}
            <rect
              x={-hitSlopSize / 2}
              y={-hitSlopSize / 2}
              width={hitSlopSize}
              height={hitSlopSize}
              fill="transparent"
            />

            {transitMarkerActive && isCurrent ? (
              <circle r="18" fill="hsl(var(--color-success))" opacity="0.22" />
            ) : null}
            <StarStatusRings node={node} isCurrent={isCurrent} isInspected={isInspected} />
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
