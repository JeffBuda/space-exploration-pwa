import { useId, useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { BodyMarker } from '@/components/screens/OrbitBodyMarker';
import { ActionButton } from '@/components/elements/ActionButton';
import { useOrbitViewport, useRenderedScale } from '@/hooks/useOrbitViewport';
import {
  getStarSpectrum,
  layoutSystemOrbits,
  type OrbitPlacement,
} from '@/engine/systemOrbitLayout';
import type { CelestialBody } from '@/lib/game';

const VIEW_WIDTH = 390;
const VIEW_HEIGHT = 440;
const CENTER_X = VIEW_WIDTH / 2;
const CENTER_Y = VIEW_HEIGHT / 2;
const MIN_TOUCH_PX = 44;
const MAX_LAYOUT_RADIUS = 170;
const STAR_RADIUS = 14;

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

function StarCore({ color, gradientId }: { color: string; gradientId: string }) {
  return (
    <g data-testid="orbit-star" data-star-color={color}>
      <defs>
        <radialGradient id={gradientId}>
          <stop offset="0%" stopColor={color} stopOpacity="1" />
          <stop offset="45%" stopColor={color} stopOpacity="0.55" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={STAR_RADIUS * 2.6} fill={`url(#${gradientId})`} />
      <circle r={STAR_RADIUS * 0.6} fill={color} />
    </g>
  );
}

function OrbitRing({ placement, parent }: { placement: OrbitPlacement; parent?: OrbitPlacement }) {
  const r = placement.ringRadius;
  return (
    <ellipse
      cx={parent?.x ?? 0}
      cy={parent?.y ?? 0}
      rx={r}
      ry={r * placement.ringRatio}
      fill="none"
      stroke="hsl(var(--border))"
      strokeWidth={parent ? 0.6 : 0.8}
      strokeDasharray={parent ? '2 2' : undefined}
    />
  );
}

function OrbitRings({ placements }: { placements: readonly OrbitPlacement[] }) {
  const placed = new Map(placements.map((p) => [p.bodyId, p]));
  return (
    <>
      {placements.map((p) => (
        <OrbitRing
          key={`ring-${p.bodyId}`}
          placement={p}
          parent={p.parentBodyId ? placed.get(p.parentBodyId) : undefined}
        />
      ))}
    </>
  );
}

function ZoomControls({ viewport }: { viewport: ReturnType<typeof useOrbitViewport> }) {
  return (
    <div className="absolute right-2 top-2 flex flex-col gap-1">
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
      <ActionButton variant="outline" size="icon" aria-label="Reset zoom" onClick={viewport.reset}>
        <RotateCcw className="h-4 w-4" />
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
  const layout = useMemo(
    () => layoutSystemOrbits(originalSeed, bodies, MAX_LAYOUT_RADIUS),
    [originalSeed, bodies]
  );
  // Crowded systems that exceed the viewport start zoomed out so every ring is visible.
  const viewport = useOrbitViewport(
    VIEW_WIDTH,
    initialZoom ?? Math.min(1, MAX_LAYOUT_RADIUS / layout.extent)
  );
  const star = useMemo(() => getStarSpectrum(originalSeed, systemId), [originalSeed, systemId]);
  const byId = new Map(bodies.map((b) => [b.id, b]));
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
        <g
          transform={`translate(${CENTER_X + viewport.panX} ${CENTER_Y + viewport.panY}) scale(${viewport.zoom})`}
          data-testid="orbit-world"
          data-zoom={viewport.zoom}
        >
          <OrbitRings placements={layout.placements} />
          <StarCore color={star.color} gradientId={gradientId} />
          {ordered.map((p) => {
            const body = byId.get(p.bodyId);
            return body ? (
              <BodyMarker
                key={p.bodyId}
                body={body}
                placement={p}
                hitSize={MIN_TOUCH_PX / (viewport.zoom * pxPerUnit)}
                selected={p.bodyId === selectedBodyId}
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
