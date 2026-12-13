import { lyToCanvasPx } from '@/engine/constants';
import { lookup } from '@/lib/records';
import { cn } from '@/lib/utils';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import { MapGlyph } from './MapGlyph';
import { StarCoreCircle } from './StarCoreCircle';
import { StarNodeLabel, type RouteNodeAnnotation } from './StarNodeLabel';
import { StarStatusRings } from './StarStatusRings';

export type { RouteNodeAnnotation };

/** Route totals caption drawn under the final route node. */
export interface RouteTotalsAnnotation {
  nodeId: string;
  label: string;
}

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
  /** Cumulative route energy per route node id, when a route is plotted. */
  routeAnnotations?: Readonly<Record<string, RouteNodeAnnotation>>;
  /** Route totals caption for the final route node, when a route is plotted. */
  routeTotals?: RouteTotalsAnnotation | null;
  /** Show cumulative labels (hidden by the canvas at low zoom). */
  showCumulativeAnnotations?: boolean;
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
  onNodeTap: (nodeId: string) => void;
  annotation?: RouteNodeAnnotation;
  showCumulative?: boolean;
  totalsLabel?: string;
}

/** One star: an unscaled touch target at the projected position, glyphs at a clamped size. */
function StarNodeMarker(props: StarNodeMarkerProps) {
  const { node, isCurrent, isSelected, isInspected, isDeparted, projection, hitSlopSize } = props;
  const at = projection.project({ x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) });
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
          <StarNodeLabel
            node={node}
            isCurrent={isCurrent}
            isSelected={isSelected}
            annotation={props.annotation}
            showCumulative={props.showCumulative}
            totalsLabel={props.totalsLabel}
          />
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
  routeAnnotations,
  routeTotals,
  showCumulativeAnnotations = true,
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
          onNodeTap={onNodeTap}
          annotation={routeAnnotations ? lookup(routeAnnotations, node.id) : undefined}
          showCumulative={showCumulativeAnnotations}
          totalsLabel={routeTotals?.nodeId === node.id ? routeTotals.label : undefined}
        />
      ))}
    </>
  );
}
