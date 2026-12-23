import type { BackdropSpeck, SkyTint } from '@/lib/mapDetail';

export interface SpeckBatch {
  readonly key: string;
  readonly tint: SkyTint;
  /** Diameter of each speck on screen, px; round caps make a zero-length stroke a dot. */
  readonly strokeWidthPx: number;
  readonly opacity: number;
  readonly d: string;
}

const OPACITY_LEVELS = [0.12, 0.28, 0.42] as const;
const WIDTHS_PX = [1, 1.7] as const;
const LARGE_SPECK_RADIUS_PX = 0.6;

interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

const opacityLevel = (opacity: number): number =>
  Math.min(OPACITY_LEVELS.length - 1, Math.floor(opacity * 6));

const round1 = (n: number): number => Math.round(n * 10) / 10;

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
    group.d.push(`M${round1(p.x)} ${round1(p.y)}h0`);
    groups.set(key, group);
  }
  return [...groups].map(([key, group]) => ({
    key,
    tint: group.tint,
    strokeWidthPx: WIDTHS_PX[group.size],
    opacity: OPACITY_LEVELS[group.level],
    d: group.d.join(''),
  }));
}
