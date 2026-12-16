import { useId } from 'react';
import { getStarVisualSpec } from '@/engine/celestialAppearance';
import type { OrbitPlacement } from '@/engine/systemOrbitLayout';
import { StarCore } from '@/components/screens/OrbitViewBackdrop';
import type { MapBodyDetail } from '@/lib/mapDetail';
import { bodyRadiusPx, bodyScaleFor, type PlannedSystem } from '@/lib/mapExpansionPlan';
import { MapBodySphere } from './MapBodySphere';

const RING_STROKE = 'hsl(var(--border))';

function OrbitRing({
  placement,
  parent,
  unitPx,
}: {
  placement: OrbitPlacement;
  parent: OrbitPlacement | undefined;
  unitPx: number;
}) {
  const r = placement.ringRadius * unitPx;
  return (
    <ellipse
      cx={(parent?.x ?? 0) * unitPx}
      cy={(parent?.y ?? 0) * unitPx}
      rx={r}
      ry={r * placement.ringRatio}
      fill="none"
      stroke={RING_STROKE}
      strokeOpacity={parent ? 0.7 : 1}
      strokeWidth={parent ? 0.6 : 0.8}
      strokeDasharray={parent ? '2 2' : undefined}
    />
  );
}

export interface SystemOrbitsProps {
  planned: PlannedSystem;
  originalSeed: string;
  bodies: readonly MapBodyDetail[];
  /** Surface patterns are drawn only at the deep tier. */
  detailed: boolean;
}

/** A scanned system opened up: host star, planet and moon rings, and each body in its own art. */
export function SystemOrbits({ planned, originalSeed, bodies, detailed }: SystemOrbitsProps) {
  const gradientId = useId();
  const { unitPx, layout, node, center } = planned;
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const placed = new Map(layout.placements.map((p) => [p.bodyId, p]));
  const star = getStarVisualSpec(originalSeed, node.id);
  return (
    <g
      className="map-glyph pointer-events-none"
      data-testid={`system-expansion-${node.id}`}
      data-focus={planned.isFocus || undefined}
      transform={`translate(${center.x}, ${center.y})`}
    >
      {layout.placements.map((p) => (
        <OrbitRing
          key={`ring-${p.bodyId}`}
          placement={p}
          parent={p.parentBodyId ? placed.get(p.parentBodyId) : undefined}
          unitPx={unitPx}
        />
      ))}
      <g transform={`scale(${bodyScaleFor(unitPx)})`}>
        <StarCore spec={star} gradientId={gradientId} />
      </g>
      {layout.placements.map((p) => {
        const body = byId.get(p.bodyId);
        if (!body) return null;
        const isMoon = body.kind === 'moon';
        return (
          <g key={p.bodyId} transform={`translate(${p.x * unitPx}, ${p.y * unitPx})`}>
            <MapBodySphere
              originalSeed={originalSeed}
              bodyId={body.id}
              isMoon={isMoon}
              radiusPx={bodyRadiusPx(isMoon, unitPx)}
              rim={body.unsafe ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
              detailed={detailed}
            />
          </g>
        );
      })}
    </g>
  );
}
