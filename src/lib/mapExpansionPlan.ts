import type { StarNode } from '@/engine/mapTypes';
import { lookup } from '@/lib/records';
import type { OrbitPlacement, SystemOrbitLayout } from '@/engine/systemOrbitLayout';
import type { MapSystemDetail } from '@/lib/mapDetail';
import {
  canvasPointOf,
  nearestToCenter,
  placeLabels,
  textWidthPx,
  type LabelBox,
} from '@/lib/mapLabelPlacement';
import type { MapPoint, MapProjection } from '@/lib/mapProjection';
import { READOUT_CHAR_PX, READOUT_LINE_PX, bodyReadout, portReadout } from '@/lib/mapReadoutText';
import {
  MAP_ZOOM_TIER_START,
  mapZoomTier,
  neighbourOrbitCap,
  orbitUnitPx,
} from '@/lib/mapZoomTier';

const OFFSCREEN_MARGIN_PX = 80;
/** Body dots grow with the orbit unit, but only inside this band so art never turns chunky. */
const BODY_SCALE_BAND = { min: 0.5, max: 1.5 } as const;
const PLANET_RADIUS_PX = 10.5;
const MOON_RADIUS_PX = 5.5;
/** Port stock block sits this far below its star, under the name and tag lines. */
export const PORT_BLOCK_TOP_PX = 52;
export const BODY_LABEL_GAP_PX = 3;
/** Share of the map's half-width and half-height the innermost planet may reach from a centred star. */
const VIEWPORT_FILL = 0.8;
/** The innermost planet stays at least this far from its star, clear of the star's own tap target. */
const MIN_INNER_RING_PX = 48;
/** A moon rides at least this far from its planet, so its tap target never covers the planet's. */
const MIN_MOON_RING_PX = 48;

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** One scanned system drawn expanded: where, how big, and which body layout. */
export interface PlannedSystem {
  readonly node: StarNode;
  readonly center: MapPoint;
  /** Screen px per orbit-layout unit for planet rings. */
  readonly unitPx: number;
  /** Screen px per layout unit for moon rings; at least `unitPx`, larger when moons would crowd their planet. */
  readonly moonUnitPx: number;
  readonly layout: SystemOrbitLayout;
  /** The expanded system closest to the viewport centre; it gets the uncapped orbit size. */
  readonly isFocus: boolean;
}

export interface ExpansionInput {
  readonly nodes: readonly StarNode[];
  readonly systems: Readonly<Record<string, MapSystemDetail>>;
  readonly layouts: Readonly<Record<string, SystemOrbitLayout>>;
  readonly nearestLY: Readonly<Record<string, number>>;
  readonly projection: MapProjection;
  readonly zoom: number;
  readonly viewport: Viewport;
}

export function bodyScaleFor(unitPx: number): number {
  return Math.min(Math.max(unitPx, BODY_SCALE_BAND.min), BODY_SCALE_BAND.max);
}

export function bodyRadiusPx(isMoon: boolean, unitPx: number): number {
  return (isMoon ? MOON_RADIUS_PX : PLANET_RADIUS_PX) * bodyScaleFor(unitPx);
}

/** The innermost planet, which the hub frames the star around. */
function innermostPlanet(layout: SystemOrbitLayout): OrbitPlacement | null {
  return layout.placements
    .filter((p) => p.parentBodyId === null)
    .reduce<OrbitPlacement | null>(
      (best, p) => (best === null || p.ringRadius < best.ringRadius ? p : best),
      null
    );
}

/**
 * Largest orbit unit at which the innermost planet, with room left for its moon ring, is still on
 * a map of this size with the star centred (how the hub frames it). Depends on the viewport only,
 * so panning never resizes orbits, and a system that already fits keeps its full size.
 */
function viewportOrbitCap(layout: SystemOrbitLayout, viewport: Viewport): number {
  const planet = innermostPlanet(layout);
  if (planet === null) return Infinity;
  const hasMoons = layout.placements.some((p) => p.parentBodyId === planet.bodyId);
  const room = hasMoons ? MIN_MOON_RING_PX : 0;
  const reach = (side: number) =>
    Math.max((VIEWPORT_FILL * Math.max(side, 1)) / 2 - room, MIN_INNER_RING_PX);
  return Math.min(
    reach(viewport.width) / Math.abs(planet.x),
    reach(viewport.height) / Math.abs(planet.y)
  );
}

/** Moon rings are drawn to the planet scale unless that would put the innermost one under `MIN_MOON_RING_PX`. */
function moonUnitFor(layout: SystemOrbitLayout, unitPx: number): number {
  const rings = layout.placements.filter((p) => p.parentBodyId !== null).map((p) => p.ringRadius);
  return rings.length === 0 ? unitPx : Math.max(unitPx, MIN_MOON_RING_PX / Math.min(...rings));
}

/** Screen offset of a body from its star: planets at the planet scale, moons around their planet at the moon scale. */
export function bodyOffsetPx(
  planned: Pick<PlannedSystem, 'layout' | 'unitPx' | 'moonUnitPx'>,
  placement: OrbitPlacement
): MapPoint {
  const parent =
    placement.parentBodyId === null
      ? undefined
      : planned.layout.placements.find((p) => p.bodyId === placement.parentBodyId);
  if (parent === undefined) {
    return { x: placement.x * planned.unitPx, y: placement.y * planned.unitPx };
  }
  const planet = bodyOffsetPx(planned, parent);
  return {
    x: planet.x + (placement.x - parent.x) * planned.moonUnitPx,
    y: planet.y + (placement.y - parent.y) * planned.moonUnitPx,
  };
}

function isNearScreen(center: MapPoint, reachPx: number, viewport: Viewport): boolean {
  const margin = reachPx + OFFSCREEN_MARGIN_PX;
  return (
    center.x >= -margin &&
    center.x <= viewport.width + margin &&
    center.y >= -margin &&
    center.y <= viewport.height + margin
  );
}

/**
 * The scanned, on-screen systems to draw expanded. Each gets an orbit unit that grows with zoom
 * up to the deep tier, stays clear of its nearest neighbour and keeps its innermost planet on the
 * map (`viewportOrbitCap`). Past the deep breakpoint the
 * orbit art stops scaling, so zooming in only spreads systems apart: a body that is on screen at
 * the breakpoint stays on screen as the player zooms in.
 */
export function planExpansions(input: ExpansionInput): readonly PlannedSystem[] {
  const { projection, zoom, viewport } = input;
  const sizeZoom = Math.min(zoom, MAP_ZOOM_TIER_START.deep);
  const baseUnit = orbitUnitPx(sizeZoom);
  const candidates = input.nodes.flatMap((node) => {
    const layout = lookup(input.layouts, node.id);
    if (!layout || !(node.id in input.systems)) return [];
    const center = projection.project(canvasPointOf(node));
    return isNearScreen(center, layout.extent * baseUnit, viewport)
      ? [{ node, center, layout }]
      : [];
  });
  const focusId =
    mapZoomTier(zoom) === 'deep'
      ? nearestToCenter(
          candidates.map((c) => ({ id: c.node.id, at: c.center })),
          { x: viewport.width / 2, y: viewport.height / 2 }
        )
      : null;
  return candidates.map(({ node, center, layout }) => {
    const cap = neighbourOrbitCap(input.nearestLY[node.id] ?? Infinity, sizeZoom, layout.extent);
    const unitPx = Math.min(baseUnit, cap, viewportOrbitCap(layout, viewport));
    return {
      node,
      center,
      layout,
      isFocus: node.id === focusId,
      unitPx,
      moonUnitPx: moonUnitFor(layout, unitPx),
    };
  });
}

function blockBox(
  id: string,
  centerX: number,
  top: number,
  widthChars: number,
  lines: number
): LabelBox {
  const half = textWidthPx('x'.repeat(widthChars), READOUT_CHAR_PX) / 2;
  return { id, x0: centerX - half, x1: centerX + half, y0: top, y1: top + lines * READOUT_LINE_PX };
}

function bodyBoxes(planned: PlannedSystem, detail: MapSystemDetail): LabelBox[] {
  const bodies = new Map(detail.bodies.map((body) => [body.id, body]));
  return planned.layout.placements.flatMap((placement) => {
    const body = bodies.get(placement.bodyId);
    if (!body) return [];
    const offset = bodyOffsetPx(planned, placement);
    const at = { x: planned.center.x + offset.x, y: planned.center.y + offset.y };
    const block = bodyReadout(body);
    const top = at.y + bodyRadiusPx(body.kind === 'moon', planned.unitPx) + BODY_LABEL_GAP_PX;
    return [blockBox(`body:${body.id}`, at.x, top, block.widthChars, block.lineCount)];
  });
}

function portBox(planned: PlannedSystem, detail: MapSystemDetail): LabelBox[] {
  if (!planned.isFocus || !detail.port) return [];
  const block = portReadout(detail.port);
  return [
    blockBox(
      `port:${planned.node.id}`,
      planned.center.x,
      planned.center.y + PORT_BLOCK_TOP_PX,
      block.widthChars,
      block.lineCount
    ),
  ];
}

function distanceFromCenter(box: LabelBox, viewport: Viewport): number {
  return Math.hypot((box.x0 + box.x1) / 2 - viewport.width / 2, box.y0 - viewport.height / 2);
}

/**
 * Which deep-tier text blocks to draw: the focus port's stock first, then bodies nearest the
 * viewport centre outward, each kept only if it clears every block already kept, so labels
 * never overlap. Off-screen bodies are skipped.
 */
export function planReadouts(
  planned: readonly PlannedSystem[],
  systems: Readonly<Record<string, MapSystemDetail>>,
  viewport: Viewport
): ReadonlySet<string> {
  const boxes = planned.flatMap((p) => {
    const detail = lookup(systems, p.node.id);
    return detail ? [...portBox(p, detail), ...bodyBoxes(p, detail)] : [];
  });
  const onScreen = boxes.filter(
    (b) => b.x1 >= 0 && b.x0 <= viewport.width && b.y1 >= 0 && b.y0 <= viewport.height
  );
  const ports = onScreen.filter((b) => b.id.startsWith('port:'));
  const bodies = onScreen
    .filter((b) => b.id.startsWith('body:'))
    .sort((a, b) => distanceFromCenter(a, viewport) - distanceFromCenter(b, viewport));
  return placeLabels([...ports, ...bodies]);
}
