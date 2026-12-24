import type { StarVisualSpec } from '@/engine/celestialAppearance';

const STAR_RADIUS = 14;

/** Layered-glow host star in its deterministic spectral colour, corona and display radius. */
export function StarCore({ spec, gradientId }: { spec: StarVisualSpec; gradientId: string }) {
  const r = STAR_RADIUS * spec.displayRadiusScale;
  return (
    <g
      data-testid="orbit-star"
      data-star-color={spec.color}
      data-spectral-class={spec.spectralClass}
      data-corona-color={spec.coronaColor}
    >
      <defs>
        <radialGradient id={gradientId}>
          <stop offset="0%" stopColor={spec.color} stopOpacity="0.95" />
          <stop offset="28%" stopColor={spec.color} stopOpacity="0.5" />
          <stop offset="62%" stopColor={spec.glowColor} stopOpacity="0.16" />
          <stop offset="100%" stopColor={spec.glowColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={r * 3.1} fill={`url(#${gradientId})`} />
      <circle r={r * 1.45} fill={`url(#${gradientId})`} opacity={0.9} />
      <circle
        r={r * 1.12}
        fill="none"
        stroke={spec.coronaColor}
        strokeWidth={0.8}
        strokeOpacity={0.45}
      />
      <circle r={r * 0.62} fill={spec.color} />
      <circle r={r * 0.3} fill="#ffffff" opacity={0.5} />
    </g>
  );
}
