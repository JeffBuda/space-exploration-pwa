import { lyToCanvasPx } from '@/engine/constants';
import { cn } from '@/lib/utils';
import { lookup } from '@/lib/records';
import { nodeTag, type MapNodeTag } from '@/lib/mapNodeTags';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import { MapGlyph } from './MapGlyph';
import { StarCoreCircle } from './StarCoreCircle';
import { StarNodeLabel } from './StarNodeLabel';
import { StarStatusRings } from './StarStatusRings';

export interface StarNodeLayerProps {
  nodes: readonly StarNode[];
  currentLocationId: string;
  activeRoute: readonly string[];
  inspectedNodeId: string | null;
  showLabels: boolean;
  /** Touch-target edge length in screen px (>= 44). It is never zoom-scaled. */
  hitSlopSize: number;
  onNodeTap: (nodeId: string) => void;
  /** Ship mid-lane (moving), or null when parked at `currentLocationId`. */
  activeTransit: ActiveTransitVisual | null;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
  /** Per-star tags from the app; when omitted each star falls back to PORT / unscanned. */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
}

interface StarNodeMarkerProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
  isInspected: boolean;
  isDeparted: boolean;
  showLabels: boolean;
  hitSlopSize: number;
  projection: MapProjection;
  nodeTags: Readonly<Record<string, MapNodeTag>> | undefined;
  onNodeTap: (nodeId: string) => void;
}

/** One star: an unscaled touch target at the projected position, glyphs at a clamped size. */
function StarNodeMarker(props: StarNodeMarkerProps) {
  const { node, isCurrent, isSelected, isInspected, isDeparted, projection, hitSlopSize } = props;
  const at = projection.project({ x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) });
  const tag = props.nodeTags
    ? (lookup(props.nodeTags, node.id) ?? null)
    : nodeTag(node, [], isCurrent);
  const handleClick = (event: ReactMouseEvent<SVGGElement>) => {
    event.stopPropagation();
    props.onNodeTap(node.id);
  };
  return (
    <g
      transform={`translate(${at.x}, ${at.y})`}
      onClick={handleClick}
      className={cn(
        'cursor-pointer touch-none',
        props.showLabels && isCurrent ? 'pointer-events-auto' : undefined
      )}
      role="button"
      aria-label={`${node.name}${isCurrent ? ' (Current Location)' : ''}${isDeparted ? ' (Departed)' : ''}`}
    >
      {/* Screen-px >=44x44 invisible iOS thumb hitbox: zoom never shrinks or grows it. */}
      <rect
        x={-hitSlopSize / 2}
        y={-hitSlopSize / 2}
        width={hitSlopSize}
        height={hitSlopSize}
        fill="transparent"
      />
      <MapGlyph scale={projection.glyphScale}>
        <StarStatusRings
          node={node}
          isCurrent={isCurrent}
          isInspected={isInspected}
          isDeparted={isDeparted}
        />
        <StarCoreCircle node={node} isCurrent={isCurrent} isSelected={isSelected} />
        {props.showLabels ? (
          <StarNodeLabel node={node} isCurrent={isCurrent} isSelected={isSelected} tag={tag} />
        ) : null}
      </MapGlyph>
    </g>
  );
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
  projection = IDENTITY_PROJECTION,
  nodeTags,
}: StarNodeLayerProps) {
  return (
    <>
      {nodes.map((node) => (
        <StarNodeMarker
          key={node.id}
          node={node}
          // While flying, the TransitMarker is the ship; no system is "current".
          isCurrent={node.id === currentLocationId && activeTransit === null}
          isSelected={activeRoute.includes(node.id)}
          isInspected={node.id === inspectedNodeId}
          isDeparted={activeTransit?.fromNodeId === node.id}
          showLabels={showLabels}
          hitSlopSize={hitSlopSize}
          projection={projection}
          nodeTags={nodeTags}
          onNodeTap={onNodeTap}
        />
      ))}
    </>
  );
}
