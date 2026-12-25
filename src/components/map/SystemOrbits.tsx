import { useId } from 'react';
import { getStarVisualSpec } from '@/engine/celestialAppearance';
import type { OrbitPlacement } from '@/engine/systemOrbitLayout';
import { StarCore } from '@/components/screens/OrbitViewBackdrop';
import type { MapBodyDetail } from '@/lib/mapDetail';
import {
  bodyOffsetPx,
  bodyRadiusPx,
  bodyScaleFor,
  type PlannedSystem,
} from '@/lib/mapExpansionPlan';
import { MapBodySphere } from './MapBodySphere';
import { MapColonyMarker } from './MapColonyMarker';

const RING_STROKE = 'hsl(var(--border))';

const SELECTED_STROKE = 'hsl(var(--primary))';
/** Everything but the selected body fades back so the pick reads at a glance. */
const DIMMED_OPACITY = 0.45;

function ringLook(selected: boolean, isMoonRing: boolean) {
  if (selected) return { stroke: SELECTED_STROKE, strokeOpacity: 0.7, strokeWidth: 1.2 };
  return {
    stroke: RING_STROKE,
    strokeOpacity: isMoonRing ? 0.7 : 1,
    strokeWidth: isMoonRing ? 0.6 : 0.8,
  };
}

function OrbitRing({
  placement,
  planned,
  selected,
}: {
  placement: OrbitPlacement;
  planned: PlannedSystem;
  selected: boolean;
}) {
  const parent = planned.layout.placements.find((p) => p.bodyId === placement.parentBodyId);
  const centre = parent ? bodyOffsetPx(planned, parent) : { x: 0, y: 0 };
  const r = placement.ringRadius * (parent ? planned.moonUnitPx : planned.unitPx);
  return (
    <ellipse
      cx={centre.x}
      cy={centre.y}
      rx={r}
      ry={r * placement.ringRatio}
      fill="none"
      {...ringLook(selected, parent !== undefined)}
      strokeDasharray={parent ? '2 2' : undefined}
    />
  );
}

function SelectionHalo({ radiusPx }: { radiusPx: number }) {
  return (
    <circle
      data-testid="map-body-selected"
      r={radiusPx + 4}
      fill="none"
      stroke={SELECTED_STROKE}
      strokeWidth={1.5}
    />
  );
}

export interface SystemOrbitsProps {
  planned: PlannedSystem;
  originalSeed: string;
  bodies: readonly MapBodyDetail[];
  /** Surface patterns are drawn only at the deep tier. */
  detailed: boolean;
  /** Body the player picked: ringed and lit, while the others dim. */
  selectedBodyId?: string | null;
}

/** A scanned system opened up: host star, planet and moon rings, and each body in its own art. */
export function SystemOrbits({
  planned,
  originalSeed,
  bodies,
  detailed,
  selectedBodyId = null,
}: SystemOrbitsProps) {
  const gradientId = useId();
  const { unitPx, layout, node, center } = planned;
  const byId = new Map(bodies.map((body) => [body.id, body]));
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
          planned={planned}
          selected={p.bodyId === selectedBodyId}
        />
      ))}
      <g transform={`scale(${bodyScaleFor(unitPx)})`}>
        <StarCore spec={star} gradientId={gradientId} />
      </g>
      {layout.placements.map((p) => {
        const body = byId.get(p.bodyId);
        if (!body) return null;
        const isMoon = body.kind === 'moon';
        const radiusPx = bodyRadiusPx(isMoon, unitPx);
        const selected = body.id === selectedBodyId;
        const offset = bodyOffsetPx(planned, p);
        return (
          <g
            key={p.bodyId}
            transform={`translate(${offset.x}, ${offset.y})`}
            opacity={selectedBodyId && !selected ? DIMMED_OPACITY : undefined}
          >
            <MapBodySphere
              originalSeed={originalSeed}
              bodyId={body.id}
              isMoon={isMoon}
              radiusPx={radiusPx}
              rim={body.unsafe ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
              detailed={detailed}
            />
            {body.colony ? (
              <MapColonyMarker bodyId={body.id} colony={body.colony} radiusPx={radiusPx} />
            ) : null}
            {selected ? <SelectionHalo radiusPx={radiusPx + 7} /> : null}
          </g>
        );
      })}
    </g>
  );
}
