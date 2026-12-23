import { useId } from 'react';
import { lyToCanvasPx } from '@/engine/constants';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';

type Backdrop = StarMapDetail['backdrop'];

const TIER_OPACITY: Record<MapZoomTier, number> = { sector: 1, nav: 0.85, system: 0.4, deep: 0 };
const TINTS = [
  'hsl(var(--primary))',
  'hsl(var(--accent))',
  'hsl(var(--muted-foreground))',
] as const;
const RING_LABEL_FONT_PX = 10;

export interface SectorBackdropProps {
  backdrop: Backdrop;
  projection: MapProjection;
  tier: MapZoomTier;
}

/** Screen radius of a range ring: canvas px per light-year times the projection's zoom. */
function ringRadiusPx(ly: number, projection: MapProjection): number {
  const origin = projection.project({ x: 0, y: 0 });
  const unit = projection.project({ x: 1, y: 0 });
  return lyToCanvasPx(ly) * (unit.x - origin.x);
}

/** Every fourth ring is a touch stronger and carries the only label. */
const isMajorRing = (index: number): boolean => index % 4 === 3;
const isMajorSpoke = (index: number): boolean => index % 3 === 0;
const GRATICULE_STROKE = 'hsl(var(--primary))';

function RangeRing({
  ly,
  major,
  projection,
}: {
  ly: number;
  major: boolean;
  projection: MapProjection;
}) {
  const sol = projection.project({ x: 0, y: 0 });
  const r = ringRadiusPx(ly, projection);
  return (
    <>
      <circle cx={sol.x} cy={sol.y} r={r} strokeOpacity={major ? 0.2 : 0.09} />
      {major ? (
        <text
          x={sol.x}
          y={sol.y - r - 3}
          textAnchor="middle"
          fill="hsl(var(--muted-foreground))"
          fillOpacity={0.7}
          stroke="none"
          fontSize={RING_LABEL_FONT_PX}
          className="font-mono"
        >
          {ly} LY
        </text>
      ) : null}
    </>
  );
}

/** Soft graticule centred on Sol: fine concentric range rings and radial lines, in screen px. */
function CompassWheel({ backdrop, projection }: Omit<SectorBackdropProps, 'tier'>) {
  const sol = projection.project({ x: 0, y: 0 });
  const innerPx = ringRadiusPx(backdrop.ringsLY[0], projection);
  const reachPx = ringRadiusPx(backdrop.reachLY, projection);
  return (
    <g
      className="map-glyph"
      data-testid="compass-wheel"
      fill="none"
      stroke={GRATICULE_STROKE}
      strokeWidth={0.75}
    >
      {backdrop.spokeAngles.map((angle, i) => (
        <line
          key={angle}
          x1={sol.x + Math.cos(angle) * innerPx}
          y1={sol.y + Math.sin(angle) * innerPx}
          x2={sol.x + Math.cos(angle) * reachPx}
          y2={sol.y + Math.sin(angle) * reachPx}
          strokeOpacity={isMajorSpoke(i) ? 0.14 : 0.07}
        />
      ))}
      {backdrop.ringsLY.map((ly, i) => (
        <RangeRing key={ly} ly={ly} major={isMajorRing(i)} projection={projection} />
      ))}
    </g>
  );
}

function CloudGradients({ idBase }: { idBase: string }) {
  return (
    <defs>
      {TINTS.map((tint, i) => (
        <radialGradient key={tint} id={`${idBase}-${i}`}>
          <stop offset="0%" stopColor={tint} stopOpacity="1" />
          <stop offset="100%" stopColor={tint} stopOpacity="0" />
        </radialGradient>
      ))}
    </defs>
  );
}

/** Nebula wisps and specks over the known galaxy, with its sector rings; they fade out as the tiers zoom in. */
export function SectorBackdrop({ backdrop, projection, tier }: SectorBackdropProps) {
  const idBase = `cloud-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const opacity = TIER_OPACITY[tier];
  if (opacity === 0) return null;
  const at = (x: number, y: number) =>
    projection.project({ x: lyToCanvasPx(x), y: lyToCanvasPx(y) });
  return (
    <g data-testid="sector-backdrop" opacity={opacity} pointerEvents="none">
      <CloudGradients idBase={idBase} />
      {backdrop.clouds.map((cloud, i) => (
        <circle
          key={`cloud-${i}`}
          cx={at(cloud.x, cloud.y).x}
          cy={at(cloud.x, cloud.y).y}
          r={ringRadiusPx(cloud.radiusLY, projection)}
          fill={`url(#${idBase}-${cloud.tint})`}
          fillOpacity={cloud.opacity * 1.6}
        />
      ))}
      {backdrop.specks.map((speck, i) => (
        <circle
          key={`speck-${i}`}
          cx={at(speck.x, speck.y).x}
          cy={at(speck.x, speck.y).y}
          r={speck.radiusPx}
          fill="hsl(var(--foreground))"
          fillOpacity={speck.opacity}
        />
      ))}
      <CompassWheel backdrop={backdrop} projection={projection} />
    </g>
  );
}
