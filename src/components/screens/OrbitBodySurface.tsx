import type { OrbitBodyVisuals, OrbitSurfaceMarking } from '@/engine/systemOrbitVisuals';

const RING_SQUASH = 0.32;

function markingFill(marking: OrbitSurfaceMarking, visuals: OrbitBodyVisuals): string {
  const { palette } = visuals;
  if (marking.kind === 'patch') return palette.accent;
  if (marking.kind === 'spot') return palette.swirl;
  if (marking.kind === 'crater') return palette.accent;
  return marking.tone === 0 ? palette.accent : palette.wash;
}

function SurfaceMarking({
  marking,
  visuals,
  radius,
}: {
  marking: OrbitSurfaceMarking;
  visuals: OrbitBodyVisuals;
  radius: number;
}) {
  const cx = marking.x * radius;
  const cy = marking.y * radius;
  const transform = `rotate(${(marking.rotationRad * 180) / Math.PI} ${cx} ${cy})`;
  const common = {
    cx,
    cy,
    rx: marking.rx * radius,
    ry: marking.ry * radius,
    transform,
  };
  if (marking.kind === 'vein' || marking.kind === 'swirl') {
    return (
      <ellipse
        {...common}
        fill="none"
        stroke={marking.kind === 'swirl' ? visuals.palette.swirl : markingFill(marking, visuals)}
        strokeWidth={Math.max(0.7, radius * 0.15)}
        opacity={0.65}
      />
    );
  }
  return (
    <ellipse
      {...common}
      fill={markingFill(marking, visuals)}
      opacity={marking.kind === 'spot' ? 0.75 : marking.kind === 'crater' ? 0.55 : 0.65}
    />
  );
}

/** Cloud belts + markings, clipped to the sphere by the parent group. */
export function SurfacePattern({ visuals, radius }: { visuals: OrbitBodyVisuals; radius: number }) {
  const { palette } = visuals;
  return (
    <g transform={`rotate(${(visuals.rotationRad * 180) / Math.PI})`}>
      {visuals.bands.map((band, i) => (
        <rect
          key={`band-${i}`}
          x={-radius * 1.25}
          y={band.y * radius - (band.height * radius) / 2}
          width={radius * 2.5}
          height={band.height * radius}
          fill={band.tone === 0 ? palette.accent : palette.wash}
          opacity={0.5}
        />
      ))}
      {visuals.markings.map((marking, i) => (
        <SurfaceMarking key={`marking-${i}`} marking={marking} visuals={visuals} radius={radius} />
      ))}
    </g>
  );
}

/** One tilted ring band; the back half sits behind the sphere, the front arc over it. */
function RingBand({
  index,
  visuals,
  radius,
  front,
}: {
  index: number;
  visuals: OrbitBodyVisuals;
  radius: number;
  front: boolean;
}) {
  const rx = radius * (1.35 + index * 0.34);
  const ry = rx * RING_SQUASH;
  const stroke = index % 2 === 0 ? visuals.palette.ringA : visuals.palette.ringB;
  const strokeWidth = Math.max(0.9, radius * (0.22 - index * 0.02));
  if (!front) {
    return (
      <ellipse
        cx={0}
        cy={0}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={0.5}
      />
    );
  }
  return (
    <path
      d={`M ${-rx} 0 A ${rx} ${ry} 0 0 0 ${rx} 0`}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={0.85}
    />
  );
}

export function BodyRings({
  visuals,
  radius,
  front,
}: {
  visuals: OrbitBodyVisuals;
  radius: number;
  front: boolean;
}) {
  if (visuals.ringCount === 0) return null;
  return (
    <g transform={`rotate(${(visuals.ringTiltRad * 180) / Math.PI})`}>
      {Array.from({ length: visuals.ringCount }, (_, i) => (
        <RingBand key={`ring-${i}`} index={i} visuals={visuals} radius={radius} front={front} />
      ))}
    </g>
  );
}
