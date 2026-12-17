import { describe, expect, it } from 'vitest';
import { ORBIT_LAYOUT } from './constants';
import { generateUniverseFromSeed } from './universeGenerator';
import {
  FIRST_PLANET_RADIUS,
  MOON_RING_STEP,
  PLANET_RING_STEP,
  getBodyPhaseAngle,
  getLabelBox,
  getStarSpectrum,
  layoutSystemOrbits,
} from './systemOrbitLayout';

const HARVARD = ['#9bb0ff', '#aabfff', '#cad7ff', '#f8f7ff', '#fff4ea', '#ffd2a1', '#ffcc6f'];

describe('getStarSpectrum', () => {
  it('is deterministic for the same seed + system', () => {
    expect(getStarSpectrum('seed-a', 'alpher')).toEqual(getStarSpectrum('seed-a', 'alpher'));
  });

  it('always returns a Harvard spectral colour and Sol is a G-type star', () => {
    for (let i = 0; i < 200; i++) {
      expect(HARVARD).toContain(getStarSpectrum('seed-a', `sys-${i}`).color);
    }
    expect(getStarSpectrum('anything', 'sol')).toEqual({ spectralClass: 'G', color: '#fff4ea' });
  });

  it('produces a variety of spectral classes across systems and seeds', () => {
    const classes = new Set<string>();
    for (let i = 0; i < 300; i++)
      classes.add(getStarSpectrum(`seed-${i % 3}`, `sys-${i}`).spectralClass);
    expect(classes.size).toBeGreaterThanOrEqual(5);
    expect(getStarSpectrum('seed-a', 'x')).not.toBeUndefined();
  });
});

describe('getBodyPhaseAngle', () => {
  it('is stable, within [0, 2π) and varies by body', () => {
    const a = getBodyPhaseAngle('seed-a', 'p1');
    expect(getBodyPhaseAngle('seed-a', 'p1')).toBe(a);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(Math.PI * 2);
    expect(getBodyPhaseAngle('seed-a', 'p2')).not.toBe(a);
    expect(getBodyPhaseAngle('seed-b', 'p1')).not.toBe(a);
  });
});

describe('layoutSystemOrbits', () => {
  const bodies = [
    { id: 'p1', parentBodyId: null },
    { id: 'p2', parentBodyId: null },
    { id: 'm1', parentBodyId: 'p2' },
    { id: 'm2', parentBodyId: 'p2' },
    { id: 'orphan', parentBodyId: 'ghost' },
    { id: 'p3' },
  ];
  const byId = (layout: ReturnType<typeof layoutSystemOrbits>) =>
    Object.fromEntries(layout.placements.map((p) => [p.bodyId, p]));

  it('is deterministic and does not mutate input', () => {
    const frozen = Object.freeze(bodies.map((b) => Object.freeze({ ...b })));
    expect(layoutSystemOrbits('s', frozen)).toEqual(layoutSystemOrbits('s', frozen));
  });

  it('places planets on distinct, increasing rings and moons on smaller rings around their parent', () => {
    const placed = byId(layoutSystemOrbits('s', bodies));
    expect(Object.keys(placed).sort()).toEqual(['m1', 'm2', 'orphan', 'p1', 'p2', 'p3']);
    expect(placed.p1.ringRadius).toBeLessThan(placed.p2.ringRadius);
    expect(placed.p2.ringRadius).toBeLessThan(placed.p3.ringRadius);
    expect(placed.orphan.parentBodyId).toBeNull();
    expect(placed.m1.parentBodyId).toBe('p2');
    expect(placed.m1.ringRadius).toBeLessThan(placed.m2.ringRadius);
    const dist = Math.hypot(placed.m1.x - placed.p2.x, placed.m1.y - placed.p2.y);
    expect(dist).toBeCloseTo(placed.m1.ringRadius, 5);
  });

  it('never shrinks rings to fit: a crowded system reaches far past the first ring', () => {
    const planets = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}` }));
    const placed = byId(layoutSystemOrbits('s', [...planets, { id: 'cm', parentBodyId: 'p8' }]));
    expect(placed.p8.ringRadius).toBeGreaterThan(FIRST_PLANET_RADIUS * 2);
    expect(placed.cm.ringRadius).toBeGreaterThan(0);
  });

  it('spaces rings with seeded gaps whose widest is far wider than the narrowest, averaging the base step', () => {
    const planets = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}` }));
    const rings = layoutSystemOrbits('gap-seed', planets).placements.map((p) => p.ringRadius);
    const gaps = rings.slice(1).map((ring, i) => ring - rings[i]);
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(ORBIT_LAYOUT.GAP_SPREAD / 4);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThanOrEqual(
      ORBIT_LAYOUT.GAP_SPREAD * 1.001
    );
    expect(mean).toBeGreaterThan(PLANET_RING_STEP * 0.6);
    expect(mean).toBeLessThan(PLANET_RING_STEP * 1.4);
  });

  it('spreads orbits by ORBIT_LAYOUT.DISTANCE_SCALE over the original layout', () => {
    expect(FIRST_PLANET_RADIUS).toBe(
      ORBIT_LAYOUT.FIRST_PLANET_RADIUS * ORBIT_LAYOUT.DISTANCE_SCALE
    );
    expect(MOON_RING_STEP).toBe(ORBIT_LAYOUT.MOON_RING_STEP * ORBIT_LAYOUT.DISTANCE_SCALE);
  });

  it('handles an empty system', () => {
    expect(layoutSystemOrbits('s', [])).toEqual({
      placements: [],
      extent: FIRST_PLANET_RADIUS,
    });
  });
});

describe('label overlap avoidance', () => {
  interface TestBody {
    id: string;
    name: string;
    parentBodyId: string | null;
  }

  function systemOf(planets: number, moonsEach: number): TestBody[] {
    return Array.from({ length: planets }).flatMap((_, i) => {
      const name = `Sys ${String.fromCharCode(98 + i)}`;
      const planet: TestBody = { id: `p${i}`, name, parentBodyId: null };
      const moons = Array.from({ length: moonsEach }, (__, m) => ({
        id: `p${i}m${m}`,
        name: `${name}-${m + 1}`,
        parentBodyId: planet.id,
      }));
      return [planet, ...moons];
    });
  }

  function overlappingPairs(seed: string, bodies: readonly TestBody[]): string[] {
    const { placements } = layoutSystemOrbits(seed, bodies);
    const boxes = placements.map((p) => ({
      id: p.bodyId,
      box: getLabelBox(bodies.find((b) => b.id === p.bodyId) as TestBody, p),
    }));
    return boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          ({ box: b }) => a.box.x0 < b.x1 && b.x0 < a.box.x1 && a.box.y0 < b.y1 && b.y0 < a.box.y1
        )
        .map((b) => `${a.id}~${b.id}`)
    );
  }

  it('never overlaps dots or labels for up to 10 planets with 2 moons each', () => {
    for (const [planets, moons] of [
      [1, 0],
      [3, 1],
      [4, 2],
      [7, 1],
      [10, 2],
    ]) {
      for (let seed = 0; seed < 60; seed++) {
        expect(overlappingPairs(`seed-${seed}`, systemOf(planets, moons))).toEqual([]);
      }
    }
  });

  it('keeps every real generated system overlap-free', () => {
    for (const seed of Array.from({ length: 40 }, (_, i) => `world-${i}`).concat('sol-prime-001')) {
      const universe = generateUniverseFromSeed(seed);
      for (const bodies of Object.values(universe.universeBodies)) {
        const mapped = bodies.map((b) => ({
          id: b.id,
          name: b.name,
          parentBodyId: b.parentBodyId,
        }));
        expect(overlappingPairs(seed, mapped)).toEqual([]);
      }
    }
  });

  it('is still deterministic once collisions are resolved', () => {
    const bodies = systemOf(8, 2);
    expect(layoutSystemOrbits('s', bodies)).toEqual(layoutSystemOrbits('s', bodies));
  });

  it('reports an extent that grows with the number of planets', () => {
    const small = layoutSystemOrbits('s', systemOf(2, 0)).extent;
    expect(layoutSystemOrbits('s', systemOf(14, 2)).extent).toBeGreaterThan(small);
  });
});
