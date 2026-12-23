import { useId } from 'react';
import { lyToCanvasPx } from '@/engine/constants';
import type { SkyTint, StarMapDetail } from '@/lib/mapDetail';
import type { MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { batchSpecks } from './skyPaths';

type Backdrop = StarMapDetail['backdrop'];

const TIER_OPACITY: Record<MapZoomTier, number> = { sector: 1, nav: 0.85, system: 0.4, deep: 0 };
const SKY_TINTS: Record<SkyTint, string> = {
  0: 'hsl(var(--foreground))',
  1: 'hsl(var(--star-cool))',
  2: 'hsl(var(--star-warm))',
};
const SKY_TINT_KEYS: readonly SkyTint[] = [0, 1, 2];
/** The haze is 5% of full grey over black: darker than any star, and it fades at its edge. */
const HAZE_OPACITY = 0.05;
const HAZE_FILL = 'hsl(var(--muted-foreground))';
const GRATICULE_STROKE = 'hsl(var(--primary))';
const RING_LABEL_FONT_PX = 10;
const HAZE_BLUR_SHARE = 0.25;

export interface SectorBackdropProps {
  backdrop: Backdrop;
  projection: MapProjection;
  tier: MapZoomTier;
}

interface LayerProps {
  backdrop: Backdrop;
  projection: MapProjection;
}

/** Screen radius of a range ring: canvas px per light-year times the projection's zoom. */
function ringRadiusPx(ly: number, projection: MapProjection): number {
  const origin = projection.project({ x: 0, y: 0 });
  const unit = projection.project({ x: 1, y: 0 });
  return lyToCanvasPx(ly) * (unit.x - origin.x);
}

const screenPoint = (projection: MapProjection, x: number, y: number) =>
  projection.project({ x: lyToCanvasPx(x), y: lyToCanvasPx(y) });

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

function CloudGradients({ idBase }: { idBase: string }) {
  return (
    <defs>
      {SKY_TINT_KEYS.map((tint) => (
        <radialGradient key={tint} id={`${idBase}-${tint}`}>
          <stop offset="0%" stopColor={SKY_TINTS[tint]} stopOpacity="1" />
          <stop offset="100%" stopColor={SKY_TINTS[tint]} stopOpacity="0" />
        </radialGradient>
      ))}
    </defs>
  );
}

/** Faint nebula wisps inside the revealed halos. Drawn first, so the haze and stars sit over them. */
function WispField({ backdrop, projection, idBase }: LayerProps & { idBase: string }) {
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
            fill={`url(#${idBase}-${cloud.tint})`}
            fillOpacity={cloud.opacity}
          />
        );
      })}
    </>
  );
}

/**
 * Black haze that fills each revealed halo and the lane capsules between revealed systems. The
 * shapes are opaque inside one group, so overlaps do not brighten, and a blur gives a soft edge.
 */
function SkyHaze({ backdrop, projection, idBase }: LayerProps & { idBase: string }) {
  const haloPx = ringRadiusPx(backdrop.haloLY, projection);
  const filterId = `${idBase}-haze`;
  return (
    <g data-testid="sky-haze" opacity={HAZE_OPACITY} filter={`url(#${filterId})`}>
      <defs>
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={haloPx * HAZE_BLUR_SHARE} />
        </filter>
      </defs>
      <g fill={HAZE_FILL} stroke={HAZE_FILL} strokeLinecap="round">
        {backdrop.anchors.map((anchor) => {
          const at = screenPoint(projection, anchor.x, anchor.y);
          return <circle key={anchor.id} cx={at.x} cy={at.y} r={haloPx} stroke="none" />;
        })}
        {backdrop.lanes.map((lane) => {
          const a = screenPoint(projection, lane.from.x, lane.from.y);
          const b = screenPoint(projection, lane.to.x, lane.to.y);
          return (
            <line key={lane.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={haloPx * 2} />
          );
        })}
      </g>
    </g>
  );
}

/** Dim specks, batched into a few paths so the sky stays cheap to draw. */
function SpeckField({ backdrop, projection }: LayerProps) {
  const batches = batchSpecks(backdrop.specks, (x, y) => screenPoint(projection, x, y));
  return (
    <g data-testid="sky-specks" fill="none">
      {batches.map((batch) => (
        <path
          key={batch.key}
          d={batch.d}
          stroke={SKY_TINTS[batch.tint]}
          strokeWidth={batch.strokeWidthPx}
          strokeOpacity={batch.opacity}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
}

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
      <CloudGradients idBase={idBase} />
      <WispField backdrop={backdrop} projection={projection} idBase={idBase} />
      <SkyHaze backdrop={backdrop} projection={projection} idBase={idBase} />
      <SpeckField backdrop={backdrop} projection={projection} />
      <GalaxyField backdrop={backdrop} projection={projection} />
      <CompassWheel backdrop={backdrop} projection={projection} />
    </g>
  );
}
