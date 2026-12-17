import { useId, useMemo, useState } from 'react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { BodyMarker } from '@/components/screens/OrbitBodyMarker';
import { ActionButton } from '@/components/elements/ActionButton';
import { MIN_ZOOM, useOrbitViewport, useRenderedScale } from '@/hooks/useOrbitViewport';
import { layoutSystemOrbits, type OrbitPlacement } from '@/engine/systemOrbitLayout';
import { getStarVisualSpec } from '@/engine/celestialAppearance';
import { getOrbitBodyVisuals } from '@/engine/systemOrbitVisuals';
import { StarCore, Starfield } from '@/components/screens/OrbitViewBackdrop';
import type { CelestialBody } from '@/lib/game';

const VIEW_WIDTH = 390;
const VIEW_HEIGHT = 440;
const CENTER_X = VIEW_WIDTH / 2;
const CENTER_Y = VIEW_HEIGHT / 2;
const MIN_TOUCH_PX = 44;
/** Reach of the diagram that fits the viewBox: a system wider than this opens zoomed out to fit. */
const FIT_LAYOUT_RADIUS = 170;
/** A body's touch target never extends more than halfway to its nearest neighbour, so at extreme
 * zoom-out (where a 44px target balloons to hundreds of layout units) bodies still don't swallow
 * each other and every body's centre remains tappable. Isolated bodies keep a full 44px target. */
const MAX_HIT_FRACTION_OF_NEAREST_NEIGHBOUR = 0.5;

export interface StarSystemOrbitViewProps {
  originalSeed: string;
  systemId: string;
  systemName: string;
  bodies: readonly CelestialBody[];
  /** Body to ring as selected. */
  selectedBodyId?: string | null;
  onSelectBody?: (body: CelestialBody) => void;
  /** Starting zoom (clamped to the supported range); defaults to 1x. */
  initialZoom?: number;
}

/** Ring stroke: the selected body's path lights up in the primary colour. */
function ringStroke(selected: boolean, isMoonRing: boolean) {
  if (selected) return { stroke: 'hsl(var(--primary))', strokeWidth: 1.2, strokeOpacity: 0.55 };
  return {
    stroke: 'hsl(var(--border))',
    strokeWidth: isMoonRing ? 0.6 : 0.8,
    strokeOpacity: isMoonRing ? 0.75 : 1,
  };
}

function OrbitRing({
  placement,
  parent,
  selected,
}: {
  placement: OrbitPlacement;
  parent?: OrbitPlacement;
  selected: boolean;
}) {
  const r = placement.ringRadius;
  return (
    <ellipse
      cx={parent?.x ?? 0}
      cy={parent?.y ?? 0}
      rx={r}
      ry={r * placement.ringRatio}
      fill="none"
      {...ringStroke(selected, parent !== undefined)}
      strokeDasharray={parent ? '2 2' : undefined}
    />
  );
}

function OrbitRings({
  placements,
  selectedBodyId,
}: {
  placements: readonly OrbitPlacement[];
  selectedBodyId?: string | null;
}) {
  const placed = new Map(placements.map((p) => [p.bodyId, p]));
  return (
    <>
      {placements.map((p) => (
        <OrbitRing
          key={`ring-path-${p.bodyId}`}
          placement={p}
          parent={p.parentBodyId ? placed.get(p.parentBodyId) : undefined}
          selected={p.bodyId === selectedBodyId}
        />
      ))}
    </>
  );
}

function ZoomControls({ viewport }: { viewport: ReturnType<typeof useOrbitViewport> }) {
  return (
    <div className="absolute top-2 right-2 flex flex-col gap-1">
      <ActionButton
        variant="outline"
        size="icon"
        aria-label="Zoom in"
        disabled={!viewport.canZoomIn}
        onClick={viewport.zoomIn}
      >
        <Plus className="h-4 w-4" />
      </ActionButton>
      <ActionButton
        variant="outline"
        size="icon"
        aria-label="Zoom out"
        disabled={!viewport.canZoomOut}
        onClick={viewport.zoomOut}
      >
        <Minus className="h-4 w-4" />
      </ActionButton>
      <ActionButton
        variant="outline"
        size="icon"
        aria-label="Center on star"
        title="Center on star"
        onClick={viewport.reset}
      >
        <Crosshair className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

/**
 * StarSystemOrbitView — zoomable 2D diagram of a system: host star, planet rings
 * and moon rings. Purely presentational; tapping a body fires the same
 * `onSelectBody` handler as the list view.
 */
export function StarSystemOrbitView({
  originalSeed,
  systemId,
  systemName,
  bodies,
  selectedBodyId,
  onSelectBody,
  initialZoom,
}: StarSystemOrbitViewProps) {
  const gradientId = useId();
  const [svgEl, setSvgEl] = useState<SVGSVGElement | null>(null);
  const pxPerUnit = useRenderedScale(svgEl, VIEW_WIDTH);
  const layout = useMemo(() => layoutSystemOrbits(originalSeed, bodies), [originalSeed, bodies]);
  // Systems wider than the viewport start zoomed out so every ring is visible, and can zoom out that far.
  const fitZoom = FIT_LAYOUT_RADIUS / layout.extent;
  const viewport = useOrbitViewport(VIEW_WIDTH, initialZoom ?? Math.min(1, fitZoom), {
    contentRadius: layout.extent,
    minZoom: Math.min(MIN_ZOOM, fitZoom),
  });
  const star = useMemo(() => getStarVisualSpec(originalSeed, systemId), [originalSeed, systemId]);
  const visualsById = useMemo(
    () =>
      new Map(
        layout.placements.map((p) => [
          p.bodyId,
          getOrbitBodyVisuals(originalSeed, p.bodyId, p.parentBodyId !== null),
        ])
      ),
    [originalSeed, layout]
  );
  const byId = new Map(bodies.map((b) => [b.id, b]));
  const baseHitUnits = MIN_TOUCH_PX / (viewport.zoom * pxPerUnit);
  /** Nearest-neighbour distance (layout units) for each body: used to cap touch targets so that,
   * at extreme zoom-out where a 44px target balloons to hundreds of layout units, neighbouring
   * bodies' targets no longer overlap and every body's centre stays tappable. */
  const nearestNeighbour = new Map(
    layout.placements.map((p, i) => {
      let min = Infinity;
      for (let j = 0; j < layout.placements.length; j++) {
        if (j === i) continue;
        const q = layout.placements[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < min) min = d;
      }
      return [p.bodyId, min === Infinity ? Infinity : min];
    })
  );
  const hitSizeFor = (p: OrbitPlacement) =>
    Math.min(
      baseHitUnits,
      (nearestNeighbour.get(p.bodyId) ?? Infinity) * MAX_HIT_FRACTION_OF_NEAREST_NEIGHBOUR
    );
  // Planets first so moons (and their hit boxes) paint on top.
  const ordered = [...layout.placements].sort(
    (a, b) => Number(a.parentBodyId !== null) - Number(b.parentBodyId !== null)
  );
  return (
    <div
      className="relative w-full overflow-hidden rounded-lg border border-border bg-background"
      data-testid="orbit-view"
    >
      <svg
        ref={setSvgEl}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className="block w-full"
        style={{ touchAction: 'none' }}
        role="group"
        aria-label={`${systemName} orbit diagram`}
        {...viewport.handlers}
      >
        <Starfield
          originalSeed={originalSeed}
          systemId={systemId}
          width={VIEW_WIDTH}
          height={VIEW_HEIGHT}
        />
        <g
          transform={`translate(${CENTER_X + viewport.panX} ${CENTER_Y + viewport.panY}) scale(${viewport.zoom})`}
          data-testid="orbit-world"
          data-zoom={viewport.zoom}
        >
          <OrbitRings placements={layout.placements} selectedBodyId={selectedBodyId} />
          <StarCore spec={star} gradientId={gradientId} />
          {ordered.map((p) => {
            const body = byId.get(p.bodyId);
            const visuals = visualsById.get(p.bodyId);
            return body && visuals ? (
              <BodyMarker
                key={p.bodyId}
                body={body}
                placement={p}
                hitSize={hitSizeFor(p)}
                selected={p.bodyId === selectedBodyId}
                visuals={visuals}
                onSelect={onSelectBody}
              />
            ) : null;
          })}
        </g>
      </svg>
      <ZoomControls viewport={viewport} />
    </div>
  );
}
