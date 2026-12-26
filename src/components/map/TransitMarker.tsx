import { computeTransitPose } from '@/engine/routeEngine';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import { MapGlyph } from './MapGlyph';
import { TransitReadout, type TransitReadoutView } from './TransitReadout';

export interface TransitMarkerProps {
  transit: ActiveTransitVisual;
  nodes: Record<string, StarNode>;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
  /** The warp countdown drawn under the ship; omitted, only the progress percentage shows. */
  readout?: TransitReadoutView;
}

/** Offset (map px) of the % pill above the ship so it clears the chevron and the lane. */
const READOUT_OFFSET_Y = -20;
const READOUT_WIDTH = 30;
const READOUT_HEIGHT = 12;

/** Compact "NN%" readout; stays upright because it sits outside the rotated group. */
function ProgressReadout({ percent }: { percent: number }) {
  return (
    <g transform={`translate(0, ${READOUT_OFFSET_Y})`} data-testid="transit-progress-readout">
      <rect
        x={-READOUT_WIDTH / 2}
        y={-READOUT_HEIGHT / 2}
        width={READOUT_WIDTH}
        height={READOUT_HEIGHT}
        rx="3"
        fill="hsl(var(--background))"
        fillOpacity="0.92"
        stroke="hsl(var(--primary))"
        strokeWidth="0.75"
      />
      <text
        y="3"
        textAnchor="middle"
        fill="hsl(var(--primary))"
        fontSize="8.5"
        fontWeight="bold"
        className="font-mono"
      >
        {percent}%
      </text>
    </g>
  );
}

/** Ship chevron pointing along +x; the parent group rotates it onto the lane. */
function ShipChevron() {
  return (
    <>
      <circle r="13" fill="hsl(var(--color-success))" opacity="0.22" />
      <path
        d="M9,0 L-6,-6.5 L-3,0 L-6,6.5 Z"
        fill="hsl(var(--color-success))"
        stroke="hsl(var(--background))"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </>
  );
}

/** The moving ship: a chevron aimed at the destination plus a progress readout. */
export function TransitMarker({
  transit,
  nodes,
  projection = IDENTITY_PROJECTION,
  readout,
}: TransitMarkerProps) {
  const pose = computeTransitPose(nodes, transit);
  if (!pose) return null;
  const position = projection.project(pose.position);
  const percent = Math.round(Math.min(1, Math.max(0, transit.progressRatio)) * 100);

  return (
    <g
      transform={`translate(${position.x}, ${position.y})`}
      className="pointer-events-none"
      data-testid="transit-ship-marker"
      data-heading={Math.round(pose.headingDeg)}
    >
      <MapGlyph scale={projection.glyphScale}>
        <g transform={`rotate(${pose.headingDeg})`} data-testid="transit-ship-chevron">
          <ShipChevron />
        </g>
        <ProgressReadout percent={percent} />
        {readout ? <TransitReadout {...readout} /> : null}
      </MapGlyph>
    </g>
  );
}
