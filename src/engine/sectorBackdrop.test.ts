import { describe, expect, it } from 'vitest';
import {
  BACKDROP_HALO_LY,
  BACKDROP_MAX_RINGS,
  backdropRingStep,
  backdropRings,
  buildSectorBackdrop,
  type BackdropAnchor,
} from './sectorBackdrop';

const SOL: BackdropAnchor = { id: 'sol', x: 0, y: 0 };
const NEAR: BackdropAnchor = { id: 'near', x: 60, y: -40 };
const FAR: BackdropAnchor = { id: 'far', x: -900, y: 1200 };

describe('buildSectorBackdrop', () => {
  it('is a pure function of the seed and the revealed systems', () => {
    expect(buildSectorBackdrop('seed-a', [SOL, NEAR])).toEqual(
      buildSectorBackdrop('seed-a', [SOL, NEAR])
    );
    expect(buildSectorBackdrop('seed-a', [SOL]).clouds).not.toEqual(
      buildSectorBackdrop('seed-b', [SOL]).clouds
    );
  });

  it('draws nothing but one ring until a system is revealed', () => {
    const backdrop = buildSectorBackdrop('seed-a');
    expect(backdrop.clouds).toEqual([]);
    expect(backdrop.specks).toEqual([]);
    expect(backdrop.ringsLY).toEqual([5]);
  });

  it('grows the known sky with each revealed system and keeps the earlier wisps put', () => {
    const before = buildSectorBackdrop('seed-a', [SOL]);
    const after = buildSectorBackdrop('seed-a', [SOL, NEAR]);
    expect(after.clouds.length).toBeGreaterThan(before.clouds.length);
    expect(after.clouds.slice(0, before.clouds.length)).toEqual(before.clouds);
    expect(after.specks.slice(0, before.specks.length)).toEqual(before.specks);
  });

  it('keeps every wisp and speck inside the halo of the system it belongs to', () => {
    const { clouds, specks } = buildSectorBackdrop('seed-a', [FAR]);
    expect(clouds.length).toBeGreaterThan(0);
    for (const point of [...clouds, ...specks]) {
      expect(Math.hypot(point.x - FAR.x, point.y - FAR.y)).toBeLessThanOrEqual(BACKDROP_HALO_LY);
    }
    for (const cloud of clouds) {
      expect(cloud.opacity).toBeGreaterThan(0);
      expect(cloud.opacity).toBeLessThan(0.7);
      expect(cloud.radiusLY).toBeGreaterThan(0);
    }
    expect(new Set(clouds.map((c) => c.tint)).size).toBeGreaterThan(0);
  });

  it('contains every revealed system in the outermost ring, with a spoke every 10 degrees', () => {
    const anchors = [SOL, NEAR, FAR];
    const backdrop = buildSectorBackdrop('seed-a', anchors);
    expect(backdrop.reachLY).toBe(Math.max(...backdrop.ringsLY));
    for (const anchor of anchors) {
      expect(Math.hypot(anchor.x, anchor.y)).toBeLessThanOrEqual(backdrop.reachLY);
    }
    expect(backdrop.ringsLY.length).toBeLessThanOrEqual(BACKDROP_MAX_RINGS);
    expect(backdrop.spokeAngles).toHaveLength(36);
    const steps = backdrop.spokeAngles.slice(1).map((a, i) => a - backdrop.spokeAngles[i]);
    for (const step of steps) expect(step).toBeCloseTo(Math.PI / 18, 6);
  });

  it('stops at the first ring that holds the farthest system', () => {
    const backdrop = buildSectorBackdrop('seed-a', [SOL, { id: 'edge', x: 0, y: 47 }]);
    expect(backdrop.reachLY).toBe(50);
    expect(backdrop.ringsLY).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  });
});

describe('backdropRings', () => {
  it('spaces rings every 5 LY while the galaxy is small', () => {
    expect(backdropRings(100)).toHaveLength(20);
    expect(backdropRingStep(100)).toBe(5);
  });

  it('keeps a node exactly on a ring inside that ring', () => {
    expect(backdropRings(25).at(-1)).toBe(25);
    expect(backdropRings(25.01).at(-1)).toBe(30);
  });

  it('doubles the spacing so a vast galaxy still has a readable number of rings', () => {
    expect(backdropRingStep(2743)).toBe(160);
    const rings = backdropRings(2743);
    expect(rings.length).toBeLessThanOrEqual(BACKDROP_MAX_RINGS);
    expect(rings.at(-1)).toBeGreaterThanOrEqual(2743);
  });

  it('draws one ring for a galaxy that is only Sol', () => {
    expect(backdropRings(0)).toEqual([5]);
  });
});
