import { computeTransitPose } from '@/engine/routeEngine';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import type { MapProjection } from '@/lib/mapProjection';
import { MapGlyph } from './MapGlyph';
import {
  CONTRACT_STROKE,
  HAZARD_STROKE,
  PILL_CHAR_WIDTH_PX,
  PILL_PADDING_PX,
} from './laneAppearance';
import { MAP_LABEL_FONT_PX } from './StarNodeLabel';

/** Distance of the pill's centre from the lane, so it clears the lane and node labels. */
const PILL_OFFSET_PX = 18;
const PILL_HEIGHT_PX = 20;
/** The pirate badge sits on the lane's other side from the distance pill. */
const HAZARD_OFFSET_PX = 16;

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

function pillColor(isActive: boolean, isContract: boolean): string {
  if (isContract) return CONTRACT_STROKE;
  return isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))';
}

/** Distance label on a solid `bg-background/90` pill, offset from the lane. */
function EdgeDistancePill({
  center,
  text,
  isActive,
  isContract,
  glyphScale,
}: {
  center: Point;
  text: string;
  isActive: boolean;
  isContract: boolean;
  glyphScale: number;
}) {
  const width = text.length * PILL_CHAR_WIDTH_PX + PILL_PADDING_PX;
  return (
    <g
      className="pointer-events-none"
      data-testid="lane-distance"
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
          fill={pillColor(isActive, isContract)}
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

/** Pirate marker, offset to the lane's far side so it never merges with the contract stroke or pill. */
function HazardBadge({ at, glyphScale }: { at: Point; glyphScale: number }) {
  return (
    <g
      data-testid="lane-hazard"
      transform={`translate(${at.x}, ${at.y})`}
      className="pointer-events-none"
    >
      <title>Pirated lane</title>
      <MapGlyph scale={glyphScale}>
        <circle r="9" fill="hsl(var(--background))" stroke={HAZARD_STROKE} strokeWidth="1.5" />
        <text y="4" textAnchor="middle" fill={HAZARD_STROKE} fontSize="11" fontWeight="bold">
          ⚠
        </text>
      </MapGlyph>
    </g>
  );
}

interface EdgeAnnotationsProps {
  from: Point;
  to: Point;
  /** Distance pill text, or null to hide the label. */
  text: string | null;
  isActive: boolean;
  isContract: boolean;
  isPirated: boolean;
  hopNumber: number;
  glyphScale: number;
}

/** The distance pill, hop badge and hazard badge of one lane, each in its own spot. */
export function EdgeAnnotations({
  from,
  to,
  text,
  isActive,
  isContract,
  isPirated,
  hopNumber,
  glyphScale,
}: EdgeAnnotationsProps) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const normal = upwardNormal(from, to);
  const at = (distance: number): Point => ({
    x: mid.x + normal.x * distance * glyphScale,
    y: mid.y + normal.y * distance * glyphScale,
  });
  return (
    <>
      {text === null ? null : (
        <EdgeDistancePill
          center={at(PILL_OFFSET_PX)}
          text={text}
          isActive={isActive}
          isContract={isContract}
          glyphScale={glyphScale}
        />
      )}
      {isPirated ? <HazardBadge at={at(-HAZARD_OFFSET_PX)} glyphScale={glyphScale} /> : null}
      {isActive ? <HopBadge hopNumber={hopNumber} at={mid} glyphScale={glyphScale} /> : null}
    </>
  );
}
