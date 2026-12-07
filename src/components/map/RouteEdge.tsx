import { lookup } from '@/lib/records';
import { lyToCanvasPx } from '@/engine/constants';
import { computeTransitPose } from '@/engine/routeEngine';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';

export interface RouteEdgeProps {
  edge: RouteEdge;
  nodes: Record<string, StarNode>;
  isActive: boolean;
  hopNumber: number;
  travelMinutes: number;
  showLabels: boolean;
  /** Set when the ship is flying this lane: the line splits at the ship. */
  transit?: ActiveTransitVisual | null;
}

/** Distance of the pill's centre from the lane, so it clears the lane and node labels. */
const PILL_OFFSET_PX = 13;
const PILL_HEIGHT_PX = 12;
const PILL_CHAR_WIDTH_PX = 5.2;
const PILL_PADDING_PX = 8;

interface Point {
  x: number;
  y: number;
}

/** Unit normal of the lane, flipped to point up-screen (right for vertical lanes),
 *  because node labels hang below their stars. */
function upwardNormal(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  const flip = ny > 0 || (ny === 0 && nx < 0);
  return flip ? { x: -nx, y: -ny } : { x: nx, y: ny };
}

/** Distance label on a solid `bg-background/90` pill, offset from the lane. */
function EdgeDistancePill({
  center,
  text,
  isActive,
}: {
  center: Point;
  text: string;
  isActive: boolean;
}) {
  const width = text.length * PILL_CHAR_WIDTH_PX + PILL_PADDING_PX;
  return (
    <g
      className="star-map-label pointer-events-none"
      data-essential={isActive}
      transform={`translate(${center.x}, ${center.y})`}
    >
      <rect
        x={-width / 2}
        y={-PILL_HEIGHT_PX / 2}
        width={width}
        height={PILL_HEIGHT_PX}
        rx="3"
        fill="hsl(var(--background))"
        fillOpacity="0.9"
      />
      <text
        y="3"
        textAnchor="middle"
        fill={isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}
        fontSize="8.5"
        className="font-mono"
      >
        {text}
      </text>
    </g>
  );
}

function HopBadge({ hopNumber, at }: { hopNumber: number; at: Point }) {
  return (
    <g transform={`translate(${at.x}, ${at.y})`} className="pointer-events-none">
      <circle r="7" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="1.5" />
      <text
        y="3"
        textAnchor="middle"
        fill="hsl(var(--primary-foreground))"
        fontSize="8"
        fontWeight="bold"
        className="font-mono"
      >
        {hopNumber}
      </text>
    </g>
  );
}

/** Completed leg (origin -> ship) solid; remaining leg (ship -> destination) dashed and flowing. */
function TransitSplitLine({
  transit,
  nodes,
}: {
  transit: ActiveTransitVisual;
  nodes: Record<string, StarNode>;
}) {
  const pose = computeTransitPose(nodes, transit);
  if (!pose) return null;
  const { from, to, position } = pose;
  return (
    <>
      <line
        data-testid="transit-edge-completed"
        x1={from.x}
        y1={from.y}
        x2={position.x}
        y2={position.y}
        stroke="hsl(var(--color-success))"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <line
        data-testid="transit-edge-remaining"
        x1={position.x}
        y1={position.y}
        x2={to.x}
        y2={to.y}
        stroke="hsl(var(--primary))"
        strokeWidth={2.5}
        strokeDasharray="6 4"
        className="animate-hyperlane-flow"
      />
    </>
  );
}

interface EdgeLineProps {
  a: Point;
  b: Point;
  isActive: boolean;
  transit: ActiveTransitVisual | null;
  nodes: Record<string, StarNode>;
}

/** The lane itself: split at the ship while it flies this lane, otherwise one plain line. */
function EdgeLine({ a, b, isActive, transit, nodes }: EdgeLineProps) {
  if (transit) return <TransitSplitLine transit={transit} nodes={nodes} />;
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={isActive ? 'hsl(var(--primary))' : 'hsl(var(--border))'}
      strokeWidth={isActive ? 2.5 : 1.5}
      strokeDasharray={isActive ? undefined : '3 3'}
    />
  );
}

export function RouteEdge({
  edge,
  nodes,
  isActive,
  hopNumber,
  travelMinutes,
  showLabels,
  transit = null,
}: RouteEdgeProps) {
  const n1 = lookup(nodes, edge.sourceId);
  const n2 = lookup(nodes, edge.targetId);
  if (!n1 || !n2) return null;

  const p1 = { x: lyToCanvasPx(n1.x), y: lyToCanvasPx(n1.y) };
  const p2 = { x: lyToCanvasPx(n2.x), y: lyToCanvasPx(n2.y) };
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const normal = upwardNormal(p1, p2);
  const pillCenter = {
    x: mid.x + normal.x * PILL_OFFSET_PX,
    y: mid.y + normal.y * PILL_OFFSET_PX,
  };

  return (
    <g data-testid={`route-edge-${edge.sourceId}-${edge.targetId}`}>
      <EdgeLine a={p1} b={p2} isActive={isActive} transit={transit} nodes={nodes} />
      {showLabels && !transit ? (
        <EdgeDistancePill
          center={pillCenter}
          text={`${edge.distanceLY} LY · ${travelMinutes}m`}
          isActive={isActive}
        />
      ) : null}
      {isActive && !transit ? <HopBadge hopNumber={hopNumber} at={mid} /> : null}
    </g>
  );
}
