import { lazy, Suspense } from 'react';
import { HeroBanner } from '@/components/elements/HeroBanner';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { describeBodyVisual, type BodyVisualSpec } from '@/engine/celestialAppearance';

/** Lazy so the planet painter stays out of the main bundle until a body is orbited. */
const CelestialBodyArt = lazy(async () => ({
  default: (await import('@/components/celestial/CelestialBodyArt')).CelestialBodyArt,
}));

export interface OrbitingHeroProps {
  bodyName: string;
  /** Moons orbiting this body; the count is shown beside the name when non-zero. */
  moonCount: number;
  isScanned: boolean;
  /** Profit share of the running colony, or null when the body has none. */
  colonySharePct: number | null;
  /** Canonical appearance of this body; without it the name and chips stand alone. */
  visualSpec?: BodyVisualSpec;
}

function OrbitBadges({
  moonCount,
  colonySharePct,
}: Pick<OrbitingHeroProps, 'moonCount' | 'colonySharePct'>) {
  return (
    <>
      {moonCount === 0 ? null : (
        <StatusBadge tone="neutral" compact>
          {moonCount} {moonCount === 1 ? 'moon' : 'moons'}
        </StatusBadge>
      )}
      {colonySharePct === null ? null : (
        <StatusBadge tone="success" compact>
          Colony active · {colonySharePct}%
        </StatusBadge>
      )}
    </>
  );
}

/**
 * The orbited body at the top of the orbit sheet: its picture, name and chips as one compact
 * banner. The picture is muted until the body is scanned.
 */
export function OrbitingHero({
  bodyName,
  moonCount,
  isScanned,
  colonySharePct,
  visualSpec,
}: OrbitingHeroProps) {
  const badges = <OrbitBadges moonCount={moonCount} colonySharePct={colonySharePct} />;
  if (!visualSpec) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-title font-bold text-foreground">{bodyName}</h2>
        {badges}
      </div>
    );
  }
  return (
    <HeroBanner
      data-testid="orbiting-body-art"
      title={bodyName}
      badges={badges}
      art={
        <Suspense fallback={null}>
          <CelestialBodyArt
            spec={visualSpec}
            muted={!isScanned}
            label={`${bodyName}: ${describeBodyVisual(visualSpec)}${isScanned ? '' : ', unscanned'}`}
          />
        </Suspense>
      }
    />
  );
}
