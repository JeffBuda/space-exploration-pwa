import { lyToCanvasPx } from '@/engine/constants';
import type { BackdropSpeck, SkyTint } from '@/lib/mapDetail';
import type { MapProjection } from '@/lib/mapProjection';

export interface SpeckBatch {
  readonly key: string;
  readonly tint: SkyTint;
  /** Radius of each speck on screen, px. */
  readonly radiusPx: number;
  readonly opacity: number;
  readonly d: string;
}

const OPACITY_LEVELS = [0.12, 0.28, 0.42] as const;
const RADII_PX = [0.4, 0.8] as const;
const LARGE_SPECK_RADIUS_PX = 0.6;

interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

const opacityLevel = (opacity: number): number =>
  Math.min(OPACITY_LEVELS.length - 1, Math.floor(opacity * 6));

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** One filled circle, as a path: filling is much cheaper than stroking many zero-length dots. */
const dot = (x: number, y: number, r: number): string =>
  `M${round1(x - r)} ${round1(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

/**
 * Groups specks by tint, size and brightness so the sky is a few SVG paths, not one element per
 * speck. Each speck keeps its own position; only its brightness and size are quantised.
 */
export function batchSpecks(
  specks: readonly BackdropSpeck[],
  project: (x: number, y: number) => ScreenPoint
): SpeckBatch[] {
  const groups = new Map<string, { tint: SkyTint; size: number; level: number; d: string[] }>();
  for (const speck of specks) {
    const size = speck.radiusPx < LARGE_SPECK_RADIUS_PX ? 0 : 1;
    const level = opacityLevel(speck.opacity);
    const key = `${speck.tint}-${size}-${level}`;
    const p = project(speck.x, speck.y);
    const group = groups.get(key) ?? { tint: speck.tint, size, level, d: [] };
    group.d.push(dot(p.x, p.y, RADII_PX[group.size]));
    groups.set(key, group);
  }
  return [...groups].map(([key, group]) => ({
    key,
    tint: group.tint,
    radiusPx: RADII_PX[group.size],
    opacity: OPACITY_LEVELS[group.level],
    d: group.d.join(''),
  }));
}

/** Screen radius of a range ring: canvas px per light-year times the projection's zoom. */
export function ringRadiusPx(ly: number, projection: MapProjection): number {
  const origin = projection.project({ x: 0, y: 0 });
  const unit = projection.project({ x: 1, y: 0 });
  return lyToCanvasPx(ly) * (unit.x - origin.x);
}

export const screenPoint = (projection: MapProjection, x: number, y: number) =>
  projection.project({ x: lyToCanvasPx(x), y: lyToCanvasPx(y) });
