import { memo } from 'react';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { MapProjection } from '@/lib/mapProjection';
import { ringRadiusPx, screenPoint } from './skyPaths';

interface SkyHazeProps {
  backdrop: StarMapDetail['backdrop'];
  projection: MapProjection;
  idBase: string;
}

/** The haze is 5% of full grey over black: darker than any star, and it fades at its edge. */
const HAZE_OPACITY = 0.05;
const HAZE_FILL = 'hsl(var(--muted-foreground))';
const LANE_LAYER_OPACITY = 0.4;

/** Lane widths as shares of the halo's diameter: stacked strokes give a soft cross-section, no filter. */
const LANE_LAYER_SHARES = [1, 0.75, 0.5] as const;

function HaloGradient({ idBase }: { idBase: string }) {
  return (
    <radialGradient id={`${idBase}-halo`}>
      <stop offset="0%" stopColor={HAZE_FILL} stopOpacity="1" />
      <stop offset="60%" stopColor={HAZE_FILL} stopOpacity="0.8" />
      <stop offset="100%" stopColor={HAZE_FILL} stopOpacity="0" />
    </radialGradient>
  );
}

/**
 * Black haze over each revealed halo and the lane capsules between revealed systems. Halos fade
 * out radially and each lane is a few stacked round-capped strokes, so the edge is soft without an
 * SVG blur, which is too slow to repaint on pan and zoom.
 */
export const SkyHaze = memo(function SkyHaze({ backdrop, projection, idBase }: SkyHazeProps) {
  const haloPx = ringRadiusPx(backdrop.haloLY, projection);
  return (
    <g data-testid="sky-haze" opacity={HAZE_OPACITY}>
      <defs>
        <HaloGradient idBase={idBase} />
      </defs>
      {backdrop.anchors.map((anchor) => {
        const at = screenPoint(projection, anchor.x, anchor.y);
        return (
          <circle key={anchor.id} cx={at.x} cy={at.y} r={haloPx} fill={`url(#${idBase}-halo)`} />
        );
      })}
      {backdrop.lanes.map((lane) => (
        <LaneHaze key={lane.id} lane={lane} projection={projection} haloPx={haloPx} />
      ))}
    </g>
  );
});

function LaneHaze({
  lane,
  projection,
  haloPx,
}: {
  lane: StarMapDetail['backdrop']['lanes'][number];
  projection: MapProjection;
  haloPx: number;
}) {
  const a = screenPoint(projection, lane.from.x, lane.from.y);
  const b = screenPoint(projection, lane.to.x, lane.to.y);
  return (
    <g fill="none" stroke={HAZE_FILL} strokeLinecap="round" strokeOpacity={LANE_LAYER_OPACITY}>
      {LANE_LAYER_SHARES.map((share) => (
        <line key={share} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={haloPx * 2 * share} />
      ))}
    </g>
  );
}
