import { useId, useMemo } from 'react';
import { getOrbitBodyVisuals } from '@/engine/systemOrbitVisuals';
import { BodyRings, SurfacePattern } from '@/components/screens/OrbitBodySurface';

export interface MapBodySphereProps {
  originalSeed: string;
  bodyId: string;
  isMoon: boolean;
  /** Screen px radius before the art's own relative size. */
  radiusPx: number;
  /** Rim colour: red for scanned unsafe bodies, otherwise neutral. */
  rim: string;
  /** Surface bands and markings are drawn only once the body is big enough to show them. */
  detailed: boolean;
}

/** One body in the shared orbit art (palette, rings, surface), at a clamped screen size. */
export function MapBodySphere({
  originalSeed,
  bodyId,
  isMoon,
  radiusPx,
  rim,
  detailed,
}: MapBodySphereProps) {
  const visuals = useMemo(
    () => getOrbitBodyVisuals(originalSeed, bodyId, isMoon),
    [originalSeed, bodyId, isMoon]
  );
  const clipId = `map-body-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const r = radiusPx * visuals.radiusScale;
  return (
    <g data-testid={`map-body-${bodyId}`} data-moon={isMoon} data-ring-count={visuals.ringCount}>
      <BodyRings visuals={visuals} radius={r} front={false} />
      <clipPath id={clipId}>
        <circle r={r} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <circle r={r} fill={visuals.palette.base} />
        {detailed ? <SurfacePattern visuals={visuals} radius={r} /> : null}
      </g>
      <circle r={r} fill="none" stroke={rim} strokeWidth={1} />
      <BodyRings visuals={visuals} radius={r} front />
    </g>
  );
}
