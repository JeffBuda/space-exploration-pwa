import { describe, expect, it } from 'vitest';
import {
  BACKDROP_HALO_LY,
  BACKDROP_MAX_RINGS,
  BACKDROP_REACH_MARGIN_LY,
  backdropRingStep,
  backdropRings,
  buildSectorBackdrop,
  type BackdropAnchor,
  type BackdropLane,
  type BackdropPoint,
} from './sectorBackdrop';

const SOL: BackdropAnchor = { id: 'sol', x: 0, y: 0 };
const NEAR: BackdropAnchor = { id: 'near', x: 60, y: -40 };
const FAR: BackdropAnchor = { id: 'far', x: -900, y: 1200 };
const SOL_NEAR: BackdropLane = { id: 'sol-near', from: SOL, to: NEAR };

/** Distance from `p` to the segment `a`-`b`. */
function distanceToSegment(p: BackdropPoint, a: BackdropPoint, b: BackdropPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Distance from `p` to the nearest revealed halo's centre line: a system or a lane. */
function distanceToRevealed(
  p: BackdropPoint,
  anchors: readonly BackdropAnchor[],
  lanes: readonly BackdropLane[]
): number {
  return Math.min(
    ...anchors.map((a) => Math.hypot(p.x - a.x, p.y - a.y)),
    ...lanes.map((l) => distanceToSegment(p, l.from, l.to))
  );
}

describe('buildSectorBackdrop', () => {
  it('is a pure function of the seed and the revealed galaxy', () => {
    expect(buildSectorBackdrop('seed-a', [SOL, NEAR], [SOL_NEAR])).toEqual(
      buildSectorBackdrop('seed-a', [SOL, NEAR], [SOL_NEAR])
    );
    expect(buildSectorBackdrop('seed-a', [SOL]).specks).not.toEqual(
      buildSectorBackdrop('seed-b', [SOL]).specks
    );
  });

  it('draws nothing but one ring until a system is revealed', () => {
    const backdrop = buildSectorBackdrop('seed-a');
    expect(backdrop.specks).toEqual([]);
    expect(backdrop.galaxies).toEqual([]);
    expect(backdrop.ringsLY).toEqual([5]);
  });

  it('keeps every speck and galaxy inside the halo of a revealed system or lane', () => {
    const anchors = [SOL, NEAR, FAR];
    const backdrop = buildSectorBackdrop('seed-a', anchors, [SOL_NEAR]);
    const points = [...backdrop.specks, ...backdrop.galaxies];
    expect(points.length).toBeGreaterThan(0);
    for (const point of points) {
      expect(distanceToRevealed(point, anchors, [SOL_NEAR])).toBeLessThanOrEqual(
        BACKDROP_HALO_LY + 1e-9
      );
    }
  });

  it('scatters twice the specks per square light-year that the first, wider sky had', () => {
    const apart = Array.from({ length: 100 }, (_, i) => ({ id: `s${i}`, x: i * 1000, y: 0 }));
    const firstTuning = 20 / (Math.PI * BACKDROP_REACH_MARGIN_LY ** 2);
    const expected = 2 * firstTuning * Math.PI * BACKDROP_HALO_LY ** 2 * apart.length;
    const { specks } = buildSectorBackdrop('seed-a', apart);
    expect(specks.length / expected).toBeGreaterThan(0.95);
    expect(specks.length / expected).toBeLessThan(1.05);
  });

  it('keeps the halo tight: well under the radius of the first, wider sky', () => {
    expect(BACKDROP_HALO_LY).toBeLessThan(BACKDROP_REACH_MARGIN_LY / 2);
    const lone = buildSectorBackdrop('seed-a', [FAR]);
    for (const speck of lone.specks) {
      expect(Math.hypot(speck.x - FAR.x, speck.y - FAR.y)).toBeLessThanOrEqual(BACKDROP_HALO_LY);
    }
  });

  it('fills the sky along a long lane, between systems too far apart for their halos to meet', () => {
    const west: BackdropAnchor = { id: 'west', x: 0, y: 0 };
    const east: BackdropAnchor = { id: 'east', x: 300, y: 0 };
    const lane: BackdropLane = { id: 'west-east', from: west, to: east };
    const backdrop = buildSectorBackdrop('seed-a', [west, east], [lane]);
    const middle = backdrop.specks.filter((s) => s.x > 120 && s.x < 180);
    expect(middle.length).toBeGreaterThan(0);
    for (const s of middle) expect(Math.abs(s.y)).toBeLessThanOrEqual(BACKDROP_HALO_LY);
  });

  it('keeps earlier systems put when a new one is revealed after them', () => {
    const before = buildSectorBackdrop('seed-a', [SOL]);
    const after = buildSectorBackdrop('seed-a', [SOL, NEAR]);
    expect(after.specks.slice(0, before.specks.length)).toEqual(before.specks);
    expect(after.galaxies.slice(0, before.galaxies.length)).toEqual(before.galaxies);
  });

  it('keeps specks dim, in one of three tints, and leaves the sky otherwise black', () => {
    const backdrop = buildSectorBackdrop('seed-a', [FAR]);
    const { specks } = backdrop;
    expect(specks.length).toBeGreaterThan(0);
    expect(Object.keys(backdrop).sort()).toEqual([
      'galaxies',
      'reachLY',
      'ringsLY',
      'specks',
      'spokeAngles',
    ]);
    for (const speck of specks) {
      expect(speck.opacity).toBeGreaterThan(0);
      expect(speck.opacity).toBeLessThanOrEqual(0.5);
      expect([0, 1, 2]).toContain(speck.tint);
    }
  });

  it('places a few galaxies across many revealed systems', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ id: `s${i}`, x: i * 10, y: 0 }));
    expect(buildSectorBackdrop('seed-a', many).galaxies.length).toBeGreaterThan(0);
  });

  it('reaches the first ring beyond the farthest revealed system, with a spoke every 10 degrees', () => {
    const anchors = [SOL, NEAR, FAR];
    const backdrop = buildSectorBackdrop('seed-a', anchors, [SOL_NEAR]);
    const farthestEdge = Math.hypot(FAR.x, FAR.y) + BACKDROP_REACH_MARGIN_LY;
    expect(backdrop.reachLY).toBeGreaterThanOrEqual(farthestEdge);
    expect(backdrop.reachLY).toBe(Math.max(...backdrop.ringsLY));
    expect(backdrop.ringsLY.length).toBeLessThanOrEqual(BACKDROP_MAX_RINGS);
    expect(backdrop.spokeAngles).toHaveLength(36);
    const steps = backdrop.spokeAngles.slice(1).map((a, i) => a - backdrop.spokeAngles[i]);
    for (const step of steps) expect(step).toBeCloseTo(Math.PI / 18, 6);
  });

  it('stops at the first ring that holds the farthest revealed system and its margin', () => {
    const backdrop = buildSectorBackdrop('seed-a', [SOL, { id: 'edge', x: 0, y: 47 }]);
    expect(backdrop.reachLY).toBe(150);
    expect(backdrop.ringsLY).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150,
    ]);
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
