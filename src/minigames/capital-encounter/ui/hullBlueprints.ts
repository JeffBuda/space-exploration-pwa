/** Top-down hull drawings, one per ship type, with where each targetable part sits. Render-only data. */
import { HULL_TARGET, SYSTEM } from '../constants';

/** A point in a hull's own box: x runs stern to nose, y runs across the beam. */
export type Slot = readonly [x: number, y: number];

export interface HullBlueprint {
  /** Where the ship's silhouette is drawn, nose to the right. */
  readonly outline: string;
  /** Mount points in the order they are fitted: a ship with n mounts uses the first n. */
  readonly beams: readonly Slot[];
  readonly launchers: readonly Slot[];
  readonly shields: readonly Slot[];
  /** The engine bell at the stern; only the player's ship has a drive. */
  readonly drive: Slot;
}

export const HULL_BOX = { width: 80, height: 56 } as const;
const MIDLINE = HULL_BOX.height / 2;

const toPoints = (points: readonly Slot[]): string => points.map(([x, y]) => `${x},${y}`).join(' ');

/** A hull symmetric about its midline, from its upper half drawn stern to nose. */
function symmetric(upper: readonly Slot[]): string {
  const last = upper.length - 1;
  const lower = Array.from({ length: last }, (_, i): Slot => {
    const [x, y] = upper[last - 1 - i];
    return [x, HULL_BOX.height - y];
  });
  return toPoints([...upper, ...lower]);
}

const PLAYER: HullBlueprint = {
  outline: symmetric([
    [8, 21],
    [10, 15],
    [22, 11],
    [40, 13],
    [56, 19],
    [74, MIDLINE],
  ]),
  beams: [
    [58, MIDLINE],
    [44, 19],
    [44, 37],
    [30, 15],
    [30, 41],
  ],
  launchers: [
    [36, 25],
    [36, 31],
    [24, 25],
    [24, 31],
  ],
  shields: [
    [67, 25],
    [67, 31],
    [60, 21],
    [60, 35],
    [52, 18],
  ],
  drive: [8, MIDLINE],
};

const GUNSHIP: HullBlueprint = {
  outline: symmetric([
    [8, 23],
    [4, 10],
    [26, 17],
    [50, 22],
    [76, MIDLINE],
  ]),
  beams: [
    [64, MIDLINE],
    [10, 15],
    [10, 41],
    [24, 20],
    [24, 36],
  ],
  launchers: [],
  shields: [
    [50, 25],
    [50, 31],
  ],
  drive: [8, MIDLINE],
};

const ROCKET_BARGE: HullBlueprint = {
  outline: symmetric([
    [6, 16],
    [10, 8],
    [50, 8],
    [66, 16],
    [74, MIDLINE],
  ]),
  beams: [[60, MIDLINE]],
  launchers: [
    [18, 17],
    [30, 17],
    [42, 17],
    [24, 39],
    [36, 39],
  ],
  shields: [
    [64, 22],
    [64, 34],
  ],
  drive: [6, MIDLINE],
};

const LANCE_FRIGATE: HullBlueprint = {
  outline: symmetric([
    [4, 25],
    [10, 21],
    [28, 21],
    [36, 15],
    [48, 15],
    [54, 21],
    [64, 24],
    [78, MIDLINE],
  ]),
  beams: [
    [37, 18],
    [47, 18],
    [37, 38],
    [47, 38],
  ],
  launchers: [
    [16, 25],
    [16, 31],
  ],
  shields: [
    [66, 26],
    [66, 30],
  ],
  drive: [4, MIDLINE],
};

const BULWARK: HullBlueprint = {
  outline: symmetric([
    [6, 22],
    [8, 10],
    [20, 4],
    [50, 4],
    [68, 14],
    [72, 24],
    [72, MIDLINE],
  ]),
  beams: [
    [32, 15],
    [32, 41],
    [20, MIDLINE],
  ],
  launchers: [[44, MIDLINE]],
  shields: [
    [66, MIDLINE],
    [62, 18],
    [62, 38],
    [54, 11],
    [54, 45],
  ],
  drive: [6, MIDLINE],
};

const PICKET: HullBlueprint = {
  outline: symmetric([
    [8, 24],
    [18, 16],
    [30, 13],
    [34, 3],
    [40, 13],
    [56, 18],
    [72, MIDLINE],
  ]),
  beams: [
    [56, MIDLINE],
    [24, 19],
    [24, 37],
  ],
  launchers: [[40, MIDLINE]],
  shields: [
    [64, 25],
    [64, 31],
    [52, 20],
  ],
  drive: [8, MIDLINE],
};

const MARAUDER: HullBlueprint = {
  outline: symmetric([
    [6, 24],
    [10, 16],
    [24, 18],
    [34, 6],
    [50, 18],
    [74, MIDLINE],
  ]),
  beams: [
    [58, MIDLINE],
    [34, 11],
    [34, 45],
  ],
  launchers: [
    [22, 25],
    [22, 31],
  ],
  shields: [
    [66, 25],
    [66, 31],
    [52, 21],
  ],
  drive: [6, MIDLINE],
};

const SNIPER: HullBlueprint = {
  outline: symmetric([
    [6, 26],
    [8, 18],
    [20, 16],
    [30, 8],
    [36, 16],
    [56, 21],
    [78, MIDLINE],
  ]),
  beams: [
    [72, MIDLINE],
    [48, 20],
    [48, 36],
  ],
  launchers: [
    [30, 13],
    [30, 43],
    [16, MIDLINE],
  ],
  shields: [
    [62, 25],
    [62, 31],
  ],
  drive: [6, MIDLINE],
};

const WARDEN: HullBlueprint = {
  outline: symmetric([
    [6, 20],
    [8, 9],
    [40, 9],
    [44, 4],
    [56, 4],
    [60, 12],
    [72, 22],
    [74, MIDLINE],
  ]),
  beams: [
    [50, 9],
    [50, 47],
    [26, 14],
    [26, 42],
  ],
  launchers: [[34, MIDLINE]],
  shields: [
    [66, 25],
    [66, 31],
    [58, 18],
  ],
  drive: [6, MIDLINE],
};

/** One hull per enemy class, in the order of `ENEMY_CLASSES`. */
export const ENEMY_HULLS: readonly HullBlueprint[] = [
  GUNSHIP,
  ROCKET_BARGE,
  LANCE_FRIGATE,
  BULWARK,
  PICKET,
  MARAUDER,
  SNIPER,
  WARDEN,
];

export const PLAYER_HULL: HullBlueprint = PLAYER;

/** The hull of an enemy class; an unknown class draws as the Gunship rather than nothing. */
export const enemyHull = (classIndex: number): HullBlueprint => ENEMY_HULLS[classIndex] ?? GUNSHIP;

/** The straight-line distance between two points. */
export const distance = (ax: number, ay: number, bx: number, by: number): number =>
  Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

const centre = (slots: readonly Slot[]): Slot => [
  slots.reduce((sum, [x]) => sum + x, 0) / slots.length,
  slots.reduce((sum, [, y]) => sum + y, 0) / slots.length,
];

/** A circle that holds a group of mounts, for marking the part a shot is aimed at. */
export interface Ring {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

const RING_MARGIN = 5;
const RING_MIN = 7;

function ringAround(slots: readonly Slot[]): Ring {
  const [x, y] = centre(slots);
  const reach = Math.max(...slots.map(([sx, sy]) => distance(sx, sy, x, y)));
  return { x, y, r: Math.max(RING_MIN, reach + RING_MARGIN) };
}

/** The mounts a ship really has: the first `count` of a hull's slots. */
export const fitted = (slots: readonly Slot[], count: number): readonly Slot[] =>
  slots.slice(0, Math.max(0, count));

/** How many of each mount a ship carries. */
export interface MountCounts {
  readonly beams: number;
  readonly launchers: number;
  readonly shields: number;
}

function partSlots(hull: HullBlueprint, counts: MountCounts, target: number): readonly Slot[] {
  if (target === SYSTEM.SHIELDS) return fitted(hull.shields, counts.shields);
  if (target === SYSTEM.BEAM) return fitted(hull.beams, counts.beams);
  if (target === SYSTEM.MISSILES) return fitted(hull.launchers, counts.launchers);
  return [];
}

/**
 * The ring around the part a target number names. The hull, and a part the ship does not carry,
 * are aimed at the hull's middle: a ring of radius 0 there.
 */
export function targetRing(hull: HullBlueprint, counts: MountCounts, target: number): Ring {
  const slots = target === HULL_TARGET ? [] : partSlots(hull, counts, target);
  return slots.length > 0 ? ringAround(slots) : { x: HULL_BOX.width / 2, y: MIDLINE, r: 0 };
}
