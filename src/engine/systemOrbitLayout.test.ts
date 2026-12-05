import { describe, expect, it } from 'vitest';
import {
  FIRST_MOON_RADIUS,
  FIRST_PLANET_RADIUS,
  MOON_RING_STEP,
  getBodyPhaseAngle,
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
  const R = 170;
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
    expect(layoutSystemOrbits('s', frozen, R)).toEqual(layoutSystemOrbits('s', frozen, R));
  });

  it('places planets on distinct, increasing rings and moons on smaller rings around their parent', () => {
    const placed = byId(layoutSystemOrbits('s', bodies, R));
    expect(Object.keys(placed).sort()).toEqual(['m1', 'm2', 'orphan', 'p1', 'p2', 'p3']);
    expect(placed.p1.ringRadius).toBeLessThan(placed.p2.ringRadius);
    expect(placed.p2.ringRadius).toBeLessThan(placed.p3.ringRadius);
    expect(placed.orphan.parentBodyId).toBeNull();
    expect(placed.m1.parentBodyId).toBe('p2');
    expect(placed.m1.ringRadius).toBe(FIRST_MOON_RADIUS);
    expect(placed.m2.ringRadius).toBe(FIRST_MOON_RADIUS + MOON_RING_STEP);
    const dist = Math.hypot(placed.m1.x - placed.p2.x, placed.m1.y - placed.p2.y);
    expect(dist).toBeCloseTo(FIRST_MOON_RADIUS, 5);
  });

  it('shrinks planet rings to fit crowded systems but never moon rings', () => {
    const crowded = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}` })).concat(
      [{ id: 'cm' }].map((m) => ({ ...m, parentBodyId: 'p8' }) as { id: string })
    );
    const placed = byId(layoutSystemOrbits('s', crowded, R));
    expect(placed.p8.ringRadius + FIRST_MOON_RADIUS).toBeLessThanOrEqual(R + 1e-9);
    expect(placed.p0.ringRadius).toBeLessThan(FIRST_PLANET_RADIUS);
    expect(placed.cm.ringRadius).toBe(FIRST_MOON_RADIUS);
  });

  it('caps planet ring growth in sparse systems', () => {
    const placed = byId(layoutSystemOrbits('s', [{ id: 'only' }], R));
    expect(placed.only.ringRadius).toBeCloseTo(FIRST_PLANET_RADIUS * 1.3, 5);
  });

  it('handles an empty system', () => {
    expect(layoutSystemOrbits('s', [], R)).toEqual({ placements: [] });
  });
});
