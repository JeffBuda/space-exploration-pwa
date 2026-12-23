import { lookup } from '@/lib/records';
import { lyToCanvasPx } from '@/engine/constants';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import { CONTRACT_STROKE, HAZARD_STROKE, laneAppearance, pillFits } from './laneAppearance';
import { EdgeAnnotations, TransitSplitLine, type Point } from './RouteEdgeParts';

export interface RouteEdgeProps {
  edge: RouteEdge;
  nodes: Record<string, StarNode>;
  isActive: boolean;
  /** Earned intel: pirates were met (or seen by a probe) on this lane. */
  isPirated?: boolean;
  /** On the shortest path to an active contract's destination. */
  isContract?: boolean;
  /** On the route to the contract the player picked: drawn bolder than any other lane. */
  isFocus?: boolean;
  hopNumber: number;
  /** Sets how the distance is written (whole LY far out, one decimal closer). */
  tier?: MapZoomTier;
  /** Set when the ship is flying this lane: the line splits at the ship. */
  transit?: ActiveTransitVisual | null;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
}

interface EdgeLineProps {
  a: Point;
  b: Point;
  isActive: boolean;
  isContract: boolean;
  isFocus: boolean;
  isPirated: boolean;
  stroke: string;
  transit: ActiveTransitVisual | null;
  nodes: Record<string, StarNode>;
  projection: MapProjection;
}

/** Unit vector perpendicular to a -> b. */
function perpendicular(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
}

/** A thin red line beside the lane: the hazard channel when the main stroke carries the plan or contract. */
function HazardRail({ a, b }: { a: Point; b: Point }) {
  const n = perpendicular(a, b);
  const gap = 5;
  return (
    <line
      data-testid="lane-hazard-rail"
      x1={a.x + n.x * gap}
      y1={a.y + n.y * gap}
      x2={b.x + n.x * gap}
      y2={b.y + n.y * gap}
      stroke={HAZARD_STROKE}
      strokeWidth={1.25}
      strokeDasharray="2 3"
    />
  );
}

/** The soft glow under a contract lane; the picked contract's route glows wider and brighter. */
function ContractHalo({ a, b, isFocus }: { a: Point; b: Point; isFocus: boolean }) {
  return (
    <line
      data-testid="lane-contract-halo"
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={CONTRACT_STROKE}
      strokeWidth={isFocus ? 12 : 6}
      strokeOpacity={isFocus ? 0.4 : 0.28}
      strokeLinecap="round"
    />
  );
}

/** Screen-px width of a lane's main stroke. */
function laneWidth(isFocus: boolean, strong: boolean): number {
  if (isFocus) return 4;
  return strong ? 2.5 : 1.5;
}

/** The lane itself: split at the ship while it flies this lane, otherwise one plain line. */
function EdgeLine({
  a,
  b,
  isActive,
  isContract,
  isFocus,
  isPirated,
  stroke,
  transit,
  nodes,
  projection,
}: EdgeLineProps) {
  if (transit) return <TransitSplitLine transit={transit} nodes={nodes} projection={projection} />;
  const strong = isActive || isContract || isPirated;
  return (
    <>
      {isContract ? <ContractHalo a={a} b={b} isFocus={isFocus} /> : null}
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={stroke}
        strokeWidth={laneWidth(isFocus, strong)}
        strokeDasharray={isActive || isContract ? undefined : '3 3'}
      />
      {isPirated && stroke !== HAZARD_STROKE ? <HazardRail a={a} b={b} /> : null}
    </>
  );
}

interface EdgeBodyProps extends Required<
  Pick<RouteEdgeProps, 'tier' | 'isPirated' | 'isContract' | 'isFocus'>
> {
  edge: RouteEdge;
  p1: Point;
  p2: Point;
  isActive: boolean;
  hopNumber: number;
  transit: ActiveTransitVisual | null;
  nodes: Record<string, StarNode>;
  projection: MapProjection;
}

/** One lane drawn between two projected points: stroke, pill, hop and hazard badges. */
function EdgeBody({ edge, p1, p2, isActive, isPirated, isContract, tier, ...rest }: EdgeBodyProps) {
  const look = laneAppearance({
    distanceLY: edge.distanceLY,
    tier,
    isActive,
    isPirated,
    isContract,
  });
  const showPill = look.isEssential || pillFits(Math.hypot(p2.x - p1.x, p2.y - p1.y), look.label);
  const { transit, nodes, projection } = rest;
  return (
    <g
      data-testid={`route-edge-${edge.sourceId}-${edge.targetId}`}
      data-pirated={isPirated || undefined}
      data-contract={isContract || undefined}
      data-focus={rest.isFocus || undefined}
    >
      <EdgeLine
        a={p1}
        b={p2}
        isActive={isActive}
        isContract={isContract}
        isFocus={rest.isFocus}
        isPirated={isPirated}
        stroke={look.stroke}
        transit={transit}
        nodes={nodes}
        projection={projection}
      />
      {transit ? null : (
        <EdgeAnnotations
          from={p1}
          to={p2}
          text={showPill ? look.label : null}
          isActive={isActive}
          isContract={isContract}
          isPirated={isPirated}
          hopNumber={rest.hopNumber}
          glyphScale={projection.glyphScale}
        />
      )}
    </g>
  );
}

export function RouteEdge({
  edge,
  nodes,
  isPirated = false,
  isContract = false,
  isFocus = false,
  tier = 'nav',
  transit = null,
  projection = IDENTITY_PROJECTION,
  ...flags
}: RouteEdgeProps) {
  const n1 = lookup(nodes, edge.sourceId);
  const n2 = lookup(nodes, edge.targetId);
  if (!n1 || !n2) return null;
  // Lanes are projected: zoom spreads the stars, while stroke widths stay in screen px.
  const p1 = projection.project({ x: lyToCanvasPx(n1.x), y: lyToCanvasPx(n1.y) });
  const p2 = projection.project({ x: lyToCanvasPx(n2.x), y: lyToCanvasPx(n2.y) });
  return (
    <EdgeBody
      edge={edge}
      p1={p1}
      p2={p2}
      isActive={flags.isActive}
      hopNumber={flags.hopNumber}
      isPirated={isPirated}
      isContract={isContract}
      isFocus={isFocus}
      tier={tier}
      transit={transit}
      nodes={nodes}
      projection={projection}
    />
  );
}
