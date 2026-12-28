import { lookup } from '@/lib/records';
import type { StarNode } from '@/engine/mapTypes';
import type { ProbeMarkerView } from '@/lib/probeView';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { probeCanvasPoint } from '@/lib/probeMapPoint';
import { probeMarkerLabelLines } from '@/lib/probeMarkerLabel';
import { MapGlyph } from './MapGlyph';

export interface ProbeMarkerLayerProps {
  markers: readonly ProbeMarkerView[];
  nodes: Record<string, StarNode>;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
  /** The zoom tier, which decides how much the label under each probe says. */
  tier?: MapZoomTier;
}

/** Distinct silhouettes per Recon Probe tier: Mk I diamond, Mk II square, Mk III hexagon. */
const TIER_SHAPE_PATH = {
  recon_mk1: 'M0,-6 L6,0 L0,6 L-6,0 Z',
  recon_mk2: 'M-5,-5 H5 V5 H-5 Z',
  recon_mk3: 'M0,-6.5 L5.6,-3.25 L5.6,3.25 L0,6.5 L-5.6,3.25 L-5.6,-3.25 Z',
} as const;

const LABEL_FIRST_LINE_Y = 24;
const LABEL_LINE_PX = 12;

/** Halo so the card stays readable over lanes and star art. */
const LABEL_HALO = {
  paintOrder: 'stroke',
  stroke: 'hsl(var(--background))',
  strokeWidth: 3,
  strokeLinejoin: 'round',
} as const;

function ProbeLabel({ lines }: { lines: readonly string[] }) {
  return (
    <g data-testid="probe-marker-label" textAnchor="middle">
      {lines.map((line, index) => (
        <text
          key={line}
          y={LABEL_FIRST_LINE_Y + index * LABEL_LINE_PX}
          className={
            index === 0
              ? 'fill-foreground font-mono text-label font-bold'
              : 'fill-muted-foreground font-mono text-label'
          }
          {...LABEL_HALO}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function ProbeMarkerGlyph({
  marker,
  x,
  y,
  glyphScale,
  lines,
}: {
  marker: ProbeMarkerView;
  x: number;
  y: number;
  glyphScale: number;
  lines: readonly string[];
}) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="pointer-events-none"
      data-testid={`probe-marker-${marker.tierId}`}
    >
      <MapGlyph scale={glyphScale}>
        <circle r="13" fill="hsl(var(--color-warning))" opacity="0.18" />
        <path
          d={lookup(TIER_SHAPE_PATH, marker.tierId) ?? TIER_SHAPE_PATH.recon_mk1}
          fill="hsl(var(--color-warning))"
          stroke="hsl(var(--background))"
          strokeWidth="1.5"
        />
        <ProbeLabel lines={lines} />
      </MapGlyph>
    </g>
  );
}

/** Telemetry markers for active probes, each with a name card under its dot. */
export function ProbeMarkerLayer({
  markers,
  nodes,
  projection = IDENTITY_PROJECTION,
  tier = 'nav',
}: ProbeMarkerLayerProps) {
  return (
    <>
      {markers.map((marker) => {
        const canvasPos = probeCanvasPoint(marker, nodes);
        if (!canvasPos) return null;
        const pos = projection.project(canvasPos);
        return (
          <ProbeMarkerGlyph
            key={marker.id}
            marker={marker}
            glyphScale={projection.glyphScale}
            lines={probeMarkerLabelLines(marker, tier, nodes)}
            {...pos}
          />
        );
      })}
    </>
  );
}
