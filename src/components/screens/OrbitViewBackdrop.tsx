import { useMemo } from 'react';
import { getOrbitStarfield } from '@/engine/systemOrbitVisuals';

const STAR_RADIUS = 14;

/** Layered-glow host star in its deterministic spectral colour. */
export function StarCore({ color, gradientId }: { color: string; gradientId: string }) {
  return (
    <g data-testid="orbit-star" data-star-color={color}>
      <defs>
        <radialGradient id={gradientId}>
          <stop offset="0%" stopColor={color} stopOpacity="0.95" />
          <stop offset="28%" stopColor={color} stopOpacity="0.5" />
          <stop offset="62%" stopColor={color} stopOpacity="0.16" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={STAR_RADIUS * 3.1} fill={`url(#${gradientId})`} />
      <circle r={STAR_RADIUS * 1.45} fill={`url(#${gradientId})`} opacity={0.9} />
      <circle
        r={STAR_RADIUS * 1.12}
        fill="none"
        stroke={color}
        strokeWidth={0.8}
        strokeOpacity={0.45}
      />
      <circle r={STAR_RADIUS * 0.62} fill={color} />
      <circle r={STAR_RADIUS * 0.3} fill="#ffffff" opacity={0.5} />
    </g>
  );
}

/** Static screen-space backdrop stars, seeded per system so reloads keep the same sky. */
export function Starfield({
  originalSeed,
  systemId,
  width,
  height,
}: {
  originalSeed: string;
  systemId: string;
  width: number;
  height: number;
}) {
  const points = useMemo(
    () => getOrbitStarfield(originalSeed, systemId, width, height),
    [originalSeed, systemId, width, height]
  );
  return (
    <g data-testid="orbit-starfield" pointerEvents="none">
      {points.map((p, i) => (
        <circle
          key={`star-${i}`}
          cx={p.x}
          cy={p.y}
          r={p.radius}
          fill="hsl(var(--foreground))"
          opacity={p.opacity * 0.5}
        />
      ))}
    </g>
  );
}
