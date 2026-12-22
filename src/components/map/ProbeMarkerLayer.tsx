import { lookup } from '@/lib/records';
import { lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import type { ProbeMarkerView } from '@/lib/probeView';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import { MapGlyph } from './MapGlyph';

export interface ProbeMarkerLayerProps {
  markers: readonly ProbeMarkerView[];
  nodes: Record<string, StarNode>;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
}

/** Distinct silhouettes per Recon Probe tier: Mk I diamond, Mk II square, Mk III hexagon. */
const TIER_SHAPE_PATH = {
  recon_mk1: 'M0,-6 L6,0 L0,6 L-6,0 Z',
  recon_mk2: 'M-5,-5 H5 V5 H-5 Z',
  recon_mk3: 'M0,-6.5 L5.6,-3.25 L5.6,3.25 L0,6.5 L-5.6,3.25 L-5.6,-3.25 Z',
} as const;

/**
 * A probe flies lanes the player may not have charted, so its position is only
 * interpolated along a lane whose ends are both on the map; otherwise it is
 * pinned to the last system it reached (the fog of war never leaks).
 */
function markerPosition(marker: ProbeMarkerView, nodes: Record<string, StarNode>) {
  const from = lookup(nodes, marker.fromNodeId);
  if (!from) return null;
  const to = lookup(nodes, marker.toNodeId);
  const t = to ? marker.progressRatio : 0;
  return {
    x: lyToCanvasPx(from.x + ((to?.x ?? from.x) - from.x) * t),
    y: lyToCanvasPx(from.y + ((to?.y ?? from.y) - from.y) * t),
  };
}

function ProbeMarkerGlyph({
  marker,
  x,
  y,
  glyphScale,
}: {
  marker: ProbeMarkerView;
  x: number;
  y: number;
  glyphScale: number;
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
        <text
          y="-16"
          textAnchor="middle"
          className="fill-foreground font-mono text-label font-bold"
          data-testid="probe-marker-readout"
        >
          {marker.remainingLY} LY
        </text>
      </MapGlyph>
    </g>
  );
}

/** Telemetry markers for active probes, with a remaining-range readout. */
export function ProbeMarkerLayer({
  markers,
  nodes,
  projection = IDENTITY_PROJECTION,
}: ProbeMarkerLayerProps) {
  return (
    <>
      {markers.map((marker) => {
        const canvasPos = markerPosition(marker, nodes);
        if (!canvasPos) return null;
        const pos = projection.project(canvasPos);
        return (
          <ProbeMarkerGlyph
            key={marker.id}
            marker={marker}
            glyphScale={projection.glyphScale}
            {...pos}
          />
        );
      })}
    </>
  );
}
