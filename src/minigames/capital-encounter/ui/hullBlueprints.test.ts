import { describe, expect, it } from 'vitest';
import { ENEMY_CLASSES, HULL_TARGET, PLAYER_LEVELS, SYSTEM } from '../constants';
import {
  enemyHull,
  ENEMY_HULLS,
  fitted,
  HULL_BOX,
  PLAYER_HULL,
  targetRing,
  type HullBlueprint,
  type Slot,
} from './hullBlueprints';

const inBox = ([x, y]: Slot): boolean =>
  x >= 0 && x <= HULL_BOX.width && y >= 0 && y <= HULL_BOX.height;

const parts = (hull: HullBlueprint): readonly Slot[] => [
  ...hull.beams,
  ...hull.launchers,
  ...hull.shields,
  hull.drive,
];

describe('the hull of every ship', () => {
  it('has one hull per enemy class, each with its own silhouette', () => {
    expect(ENEMY_HULLS).toHaveLength(ENEMY_CLASSES.length);
    const outlines = new Set([...ENEMY_HULLS, PLAYER_HULL].map((hull) => hull.outline));
    expect(outlines.size).toBe(ENEMY_HULLS.length + 1);
  });

  it('has a mount point for every beam, launcher and shield generator its class carries', () => {
    ENEMY_CLASSES.forEach(({ name, loadout }, index) => {
      const hull = ENEMY_HULLS[index];
      expect(hull.beams.length, `${name} beams`).toBeGreaterThanOrEqual(loadout.beamMounts);
      expect(hull.launchers.length, `${name} launchers`).toBeGreaterThanOrEqual(loadout.launchers);
      expect(hull.shields.length, `${name} shields`).toBeGreaterThanOrEqual(loadout.shieldGens);
    });
  });

  it('has a mount point for the player at the top upgrade level', () => {
    const top = (table: readonly number[]) => Math.max(...table);
    expect(PLAYER_HULL.beams.length).toBeGreaterThanOrEqual(top(PLAYER_LEVELS.beamMounts));
    expect(PLAYER_HULL.launchers.length).toBeGreaterThanOrEqual(top(PLAYER_LEVELS.launchers));
    expect(PLAYER_HULL.shields.length).toBeGreaterThanOrEqual(top(PLAYER_LEVELS.shieldGens));
  });

  it('keeps every mount point inside the hull box and apart from the others of its hull', () => {
    for (const hull of [...ENEMY_HULLS, PLAYER_HULL]) {
      expect(parts(hull).every(inBox)).toBe(true);
      const places = new Set(parts(hull).map(([x, y]) => `${String(x)},${String(y)}`));
      expect(places.size).toBe(parts(hull).length);
    }
  });

  it('draws an unknown class as the first rather than nothing', () => {
    expect(enemyHull(99)).toBe(ENEMY_HULLS[0]);
    expect(enemyHull(3)).toBe(ENEMY_HULLS[3]);
  });
});

describe('fitting mounts', () => {
  it('uses the first n slots, never fewer than none nor more than the hull holds', () => {
    expect(fitted(PLAYER_HULL.beams, 3)).toEqual(PLAYER_HULL.beams.slice(0, 3));
    expect(fitted(PLAYER_HULL.beams, -2)).toEqual([]);
    expect(fitted(PLAYER_HULL.launchers, 99)).toEqual(PLAYER_HULL.launchers);
  });
});

describe('the ring that marks the aimed part', () => {
  const hull = ENEMY_HULLS[1];
  const counts = { beams: 1, launchers: 5, shields: 2 };

  it('rings the mounts of the part a system number names', () => {
    const launchers = targetRing(hull, counts, SYSTEM.MISSILES);
    expect(launchers.r).toBeGreaterThan(0);
    for (const [x, y] of fitted(hull.launchers, counts.launchers)) {
      expect(Math.hypot(x - launchers.x, y - launchers.y)).toBeLessThanOrEqual(launchers.r);
    }
    expect(targetRing(hull, counts, SYSTEM.SHIELDS).r).toBeGreaterThan(0);
    expect(targetRing(hull, counts, SYSTEM.BEAM).r).toBeGreaterThan(0);
  });

  it('aims the hull, or a part the ship does not carry, at the hull middle', () => {
    const middle = { x: HULL_BOX.width / 2, y: HULL_BOX.height / 2, r: 0 };
    expect(targetRing(hull, counts, HULL_TARGET)).toEqual(middle);
    expect(targetRing(hull, { ...counts, launchers: 0 }, SYSTEM.MISSILES)).toEqual(middle);
    expect(targetRing(hull, counts, SYSTEM.DRIVE)).toEqual(middle);
  });
});
