import type { StarNode } from '@/engine/mapTypes';
import { lookup } from '@/lib/records';
import type { SystemOrbitLayout } from '@/engine/systemOrbitLayout';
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
import { mapZoomTier, neighbourOrbitCap, orbitUnitPx } from '@/lib/mapZoomTier';

const OFFSCREEN_MARGIN_PX = 80;
/** A system's farthest planet or moon sits within this share of the shorter viewport side from its star. */
const ORBIT_REACH_VIEWPORT_SHARE = 0.5;
/** Body dots grow with the orbit unit, but only inside this band so art never turns chunky. */
const BODY_SCALE_BAND = { min: 0.5, max: 1.5 } as const;
const PLANET_RADIUS_PX = 10.5;
const MOON_RADIUS_PX = 5.5;
/** Port stock block sits this far below its star, under the name and tag lines. */
export const PORT_BLOCK_TOP_PX = 52;
export const BODY_LABEL_GAP_PX = 3;

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** One scanned system drawn expanded: where, how big, and which body layout. */
export interface PlannedSystem {
  readonly node: StarNode;
  readonly center: MapPoint;
  /** Screen px per orbit-layout unit. */
  readonly unitPx: number;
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
 * but stays clear of its nearest neighbour; at the deep tier the system nearest the viewport
 * centre is exempt from that cap so its bodies and labels get room. Every unit also stays inside
 * the viewport, so zooming in never pushes a system's planets and moons off screen.
 */
export function planExpansions(input: ExpansionInput): readonly PlannedSystem[] {
  const { projection, zoom, viewport } = input;
  const baseUnit = orbitUnitPx(zoom);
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
    const cap = neighbourOrbitCap(input.nearestLY[node.id] ?? Infinity, zoom, layout.extent);
    const isFocus = node.id === focusId;
    const clearUnit = isFocus ? baseUnit : Math.min(baseUnit, cap);
    const unitPx = Math.min(clearUnit, viewportOrbitCap(layout.extent, viewport));
    return { node, center, layout, isFocus, unitPx };
  });
}

/** Largest orbit-unit size at which a system's whole layout still reaches inside the viewport. */
export function viewportOrbitCap(extent: number, viewport: Viewport): number {
  const shortSide = Math.max(Math.min(viewport.width, viewport.height), 1);
  return (ORBIT_REACH_VIEWPORT_SHARE * shortSide) / Math.max(extent, 1);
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
    const at = {
      x: planned.center.x + placement.x * planned.unitPx,
      y: planned.center.y + placement.y * planned.unitPx,
    };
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
