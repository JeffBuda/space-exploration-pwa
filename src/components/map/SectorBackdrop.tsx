import { memo, useId } from 'react';
import type { SkyTint, StarMapDetail } from '@/lib/mapDetail';
import type { MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { SkyHaze } from './SkyHaze';
import { batchSpecks, ringRadiusPx, screenPoint } from './skyPaths';

type Backdrop = StarMapDetail['backdrop'];

const TIER_OPACITY: Record<MapZoomTier, number> = { sector: 1, nav: 0.85, system: 0.4, deep: 0 };
const SKY_TINTS: Record<SkyTint, string> = {
  0: 'hsl(var(--foreground))',
  1: 'hsl(var(--star-cool))',
  2: 'hsl(var(--star-warm))',
};
const GRATICULE_STROKE = 'hsl(var(--primary))';
const RING_LABEL_FONT_PX = 10;

export interface SectorBackdropProps {
  backdrop: Backdrop;
  projection: MapProjection;
  tier: MapZoomTier;
}

interface LayerProps {
  backdrop: Backdrop;
  projection: MapProjection;
}

/** Every fourth ring is a touch stronger and carries the only label. */
const isMajorRing = (index: number): boolean => index % 4 === 3;
const isMajorSpoke = (index: number): boolean => index % 3 === 0;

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
function CompassWheel({ backdrop, projection }: LayerProps) {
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

/** Faint nebula wisps inside the revealed halos. Drawn first, so the haze and stars sit over them. */
function WispField({ backdrop, projection }: LayerProps) {
  return (
    <>
      {backdrop.clouds.map((cloud, i) => {
        const at = screenPoint(projection, cloud.x, cloud.y);
        return (
          <circle
            key={`cloud-${i}`}
            cx={at.x}
            cy={at.y}
            r={ringRadiusPx(cloud.radiusLY, projection)}
            fill={SKY_TINTS[cloud.tint]}
            fillOpacity={cloud.opacity}
          />
        );
      })}
    </>
  );
}

/** Dim specks, batched into a few paths so the sky stays cheap to draw. */
const SpeckField = memo(function SpeckField({ backdrop, projection }: LayerProps) {
  const batches = batchSpecks(backdrop.specks, (x, y) => screenPoint(projection, x, y));
  return (
    <g data-testid="sky-specks" fill="none">
      {batches.map((batch) => (
        <path
          key={batch.key}
          d={batch.d}
          fill={SKY_TINTS[batch.tint]}
          fillOpacity={batch.opacity}
        />
      ))}
    </g>
  );
});

/** A few tiny galaxies, each a small ellipse at its own angle. */
function GalaxyField({ backdrop, projection }: LayerProps) {
  return (
    <g data-testid="sky-galaxies">
      {backdrop.galaxies.map((galaxy, i) => {
        const at = screenPoint(projection, galaxy.x, galaxy.y);
        const degrees = (galaxy.angle * 180) / Math.PI;
        return (
          <ellipse
            key={`galaxy-${i}`}
            cx={at.x}
            cy={at.y}
            rx={galaxy.radiusPx}
            ry={galaxy.radiusPx * galaxy.axisRatio}
            transform={`rotate(${degrees} ${at.x} ${at.y})`}
            fill={SKY_TINTS[0]}
            fillOpacity={galaxy.opacity}
          />
        );
      })}
    </g>
  );
}

/**
 * The revealed sky: wisps, then the black haze over the halos and lanes, then specks and galaxies
 * on top, with the sector rings. It fades out as the tiers zoom in.
 */
export function SectorBackdrop({ backdrop, projection, tier }: SectorBackdropProps) {
  const idBase = `sky-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const opacity = TIER_OPACITY[tier];
  if (opacity === 0) return null;
  return (
    <g data-testid="sector-backdrop" opacity={opacity} pointerEvents="none">
      <WispField backdrop={backdrop} projection={projection} />
      <SkyHaze backdrop={backdrop} projection={projection} idBase={idBase} />
      <SpeckField backdrop={backdrop} projection={projection} />
      <GalaxyField backdrop={backdrop} projection={projection} />
      <CompassWheel backdrop={backdrop} projection={projection} />
    </g>
  );
}
