import type { MapBodyColony } from '@/lib/mapDetail';

const ACTIVE_STROKE = 'hsl(var(--color-success))';
const BUILDING_STROKE = 'hsl(var(--color-warning))';
const RING_GAP_PX = 6;
const FLAG_HEIGHT_PX = 13;
const FLAG_WIDTH_PX = 9;

export interface MapColonyMarkerProps {
  bodyId: string;
  colony: MapBodyColony;
  /** Screen px radius of the body the marker surrounds. */
  radiusPx: number;
}

/**
 * Settlement mark on a body: a ring and a pennant on the body's upper right. Solid green is an
 * active colony, dashed amber one still being built, so the two differ without relying on colour.
 */
export function MapColonyMarker({ bodyId, colony, radiusPx }: MapColonyMarkerProps) {
  const building = colony.state === 'building';
  const stroke = building ? BUILDING_STROKE : ACTIVE_STROKE;
  const ringRadius = radiusPx + RING_GAP_PX;
  const poleX = ringRadius * 0.7;
  const poleTop = -ringRadius * 0.7 - FLAG_HEIGHT_PX;
  return (
    <g data-testid={`map-colony-${bodyId}`} data-colony={colony.state}>
      <circle
        r={ringRadius}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeDasharray={building ? '3 2.5' : undefined}
      />
      <line x1={poleX} y1={poleTop} x2={poleX} y2={poleTop + FLAG_HEIGHT_PX} stroke={stroke} />
      <path
        d={`M${poleX} ${poleTop} l${FLAG_WIDTH_PX} ${FLAG_HEIGHT_PX / 4} l-${FLAG_WIDTH_PX} ${FLAG_HEIGHT_PX / 4} z`}
        fill={stroke}
        fillOpacity={building ? 0.45 : 1}
        stroke={stroke}
        strokeWidth={0.8}
      />
    </g>
  );
}
