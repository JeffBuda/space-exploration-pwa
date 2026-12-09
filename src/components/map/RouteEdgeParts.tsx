import { computeTransitPose } from '@/engine/routeEngine';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import type { MapProjection } from '@/lib/mapProjection';
import { MapGlyph } from './MapGlyph';
import { MAP_LABEL_FONT_PX } from './StarNodeLabel';

/** Distance of the pill's centre from the lane, so it clears the lane and node labels. */
const PILL_OFFSET_PX = 18;
const PILL_HEIGHT_PX = 20;
const PILL_CHAR_WIDTH_PX = 8.2;
const PILL_PADDING_PX = 10;

export interface Point {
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
  glyphScale,
}: {
  center: Point;
  text: string;
  isActive: boolean;
  glyphScale: number;
}) {
  const width = text.length * PILL_CHAR_WIDTH_PX + PILL_PADDING_PX;
  return (
    <g
      className="star-map-label pointer-events-none"
      data-essential={isActive}
      transform={`translate(${center.x}, ${center.y})`}
    >
      <MapGlyph scale={glyphScale}>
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
          y="4.8"
          textAnchor="middle"
          fill={isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}
          fontSize={MAP_LABEL_FONT_PX}
          className="font-mono"
        >
          {text}
        </text>
      </MapGlyph>
    </g>
  );
}

function HopBadge({
  hopNumber,
  at,
  glyphScale,
}: {
  hopNumber: number;
  at: Point;
  glyphScale: number;
}) {
  return (
    <g transform={`translate(${at.x}, ${at.y})`} className="pointer-events-none">
      <MapGlyph scale={glyphScale}>
        <circle
          r="7"
          fill="hsl(var(--primary))"
          stroke="hsl(var(--background))"
          strokeWidth="1.5"
        />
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
      </MapGlyph>
    </g>
  );
}

/** Completed leg (origin -> ship) solid; remaining leg (ship -> destination) dashed and flowing. */
export function TransitSplitLine({
  transit,
  nodes,
  projection,
}: {
  transit: ActiveTransitVisual;
  nodes: Record<string, StarNode>;
  projection: MapProjection;
}) {
  const pose = computeTransitPose(nodes, transit);
  if (!pose) return null;
  const from = projection.project(pose.from);
  const to = projection.project(pose.to);
  const position = projection.project(pose.position);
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

interface EdgeAnnotationsProps {
  from: Point;
  to: Point;
  /** Distance pill text, or null to hide the label. */
  text: string | null;
  isActive: boolean;
  hopNumber: number;
  glyphScale: number;
}

/** The distance pill beside a lane and, on the planned route, its hop-number badge. */
export function EdgeAnnotations({
  from,
  to,
  text,
  isActive,
  hopNumber,
  glyphScale,
}: EdgeAnnotationsProps) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const normal = upwardNormal(from, to);
  const offset = PILL_OFFSET_PX * glyphScale;
  const center = { x: mid.x + normal.x * offset, y: mid.y + normal.y * offset };
  return (
    <>
      {text === null ? null : (
        <EdgeDistancePill center={center} text={text} isActive={isActive} glyphScale={glyphScale} />
      )}
      {isActive ? <HopBadge hopNumber={hopNumber} at={mid} glyphScale={glyphScale} /> : null}
    </>
  );
}
