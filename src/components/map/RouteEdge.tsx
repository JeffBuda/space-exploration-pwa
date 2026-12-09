import { lookup } from '@/lib/records';
import { lyToCanvasPx } from '@/engine/constants';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import { EdgeAnnotations, TransitSplitLine, type Point } from './RouteEdgeParts';

export interface RouteEdgeProps {
  edge: RouteEdge;
  nodes: Record<string, StarNode>;
  isActive: boolean;
  /** Earned intel: pirates were met (or seen by a probe) on this lane. */
  isPirated?: boolean;
  hopNumber: number;
  showLabels: boolean;
  /** Set when the ship is flying this lane: the line splits at the ship. */
  transit?: ActiveTransitVisual | null;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
}

interface EdgeLineProps {
  a: Point;
  b: Point;
  isActive: boolean;
  isPirated: boolean;
  transit: ActiveTransitVisual | null;
  nodes: Record<string, StarNode>;
  projection: MapProjection;
}

/** The text on a lane's pill: its length, with a skull when pirates are known there. */
function laneLabel(distanceLY: number, isPirated: boolean): string {
  return `${isPirated ? '☠ ' : ''}${distanceLY} LY`;
}

function laneStroke(isActive: boolean, isPirated: boolean): string {
  if (isPirated) return 'hsl(var(--destructive))';
  return isActive ? 'hsl(var(--primary))' : 'hsl(var(--border))';
}

/** The lane itself: split at the ship while it flies this lane, otherwise one plain line. */
function EdgeLine({ a, b, isActive, isPirated, transit, nodes, projection }: EdgeLineProps) {
  if (transit) return <TransitSplitLine transit={transit} nodes={nodes} projection={projection} />;
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={laneStroke(isActive, isPirated)}
      strokeWidth={isActive || isPirated ? 2.5 : 1.5}
      strokeDasharray={isActive ? undefined : '3 3'}
    />
  );
}

export function RouteEdge({
  edge,
  nodes,
  isActive,
  isPirated = false,
  hopNumber,
  showLabels,
  transit = null,
  projection = IDENTITY_PROJECTION,
}: RouteEdgeProps) {
  const n1 = lookup(nodes, edge.sourceId);
  const n2 = lookup(nodes, edge.targetId);
  if (!n1 || !n2) return null;

  // Lanes are projected: zoom spreads the stars, while stroke widths stay in screen px.
  const p1 = projection.project({ x: lyToCanvasPx(n1.x), y: lyToCanvasPx(n1.y) });
  const p2 = projection.project({ x: lyToCanvasPx(n2.x), y: lyToCanvasPx(n2.y) });

  return (
    <g
      data-testid={`route-edge-${edge.sourceId}-${edge.targetId}`}
      data-pirated={isPirated || undefined}
    >
      {isPirated ? <title>Pirated lane</title> : null}
      <EdgeLine
        a={p1}
        b={p2}
        isActive={isActive}
        isPirated={isPirated}
        transit={transit}
        nodes={nodes}
        projection={projection}
      />
      {transit ? null : (
        <EdgeAnnotations
          from={p1}
          to={p2}
          text={showLabels ? laneLabel(edge.distanceLY, isPirated) : null}
          isActive={isActive}
          hopNumber={hopNumber}
          glyphScale={projection.glyphScale}
        />
      )}
    </g>
  );
}
