import { describe, expect, it } from 'vitest';
import {
  layoutSystemOrbits,
  type OrbitPlacement,
  type SystemOrbitLayout,
} from '@/engine/systemOrbitLayout';
import type { StarNode } from '@/engine/mapTypes';
import { bodyDetail, richSystem, systemDetail } from '@/test/mapDetailFixture';
import {
  bodyOffsetPx,
  bodyRadiusPx,
  bodyScaleFor,
  planExpansions,
  planReadouts,
  type ExpansionInput,
} from './mapExpansionPlan';
import { createProjection } from './mapProjection';
import { neighbourOrbitCap } from './mapZoomTier';

const node = (id: string, x: number, y = 0): StarNode => ({
  id,
  name: id,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 3,
  resourceHints: [],
});

const VIEWPORT = { width: 390, height: 844 };

function input(zoom: number, extra: Partial<ExpansionInput> = {}): ExpansionInput {
  const systems = {
    sol: richSystem('sol'),
    far: systemDetail('far', [bodyDetail({ id: 'far-a' })]),
  };
  const layouts = Object.fromEntries(
    Object.values(systems).map((s) => [s.systemId, layoutSystemOrbits('tier-seed', s.bodies)])
  );
  // 1.2 map LY is 288 screen px out at zoom 2 with the render spread: on screen, not past the margin.
  const nodes = [node('sol', 0), node('far', 1.2), node('unscanned', 2, 1)];
  return {
    nodes,
    systems,
    layouts,
    nearestLY: { sol: 2.2, far: 4, unscanned: 2.2 },
    projection: createProjection({ x: 195, y: 420, scale: zoom }),
    zoom,
    viewport: VIEWPORT,
    ...extra,
  };
}

describe('planExpansions', () => {
  it('expands only scanned systems that have a layout', () => {
    expect(planExpansions(input(2)).map((p) => p.node.id)).toEqual(['sol', 'far']);
  });

  it('skips systems far off screen', () => {
    const farAway = input(2, { projection: createProjection({ x: 9000, y: 9000, scale: 2 }) });
    expect(planExpansions(farAway)).toEqual([]);
  });

  it('grows the orbit unit with zoom but keeps it clear of the nearest neighbour below the deep tier', () => {
    const low = planExpansions(input(1.6))[0];
    const high = planExpansions(input(3.4))[0];
    expect(high.unitPx).toBeGreaterThan(low.unitPx);
    expect(high.layout.extent * high.unitPx).toBeLessThanOrEqual(0.46 * 2.2 * 5 * 24 * 3.4 + 0.001);
    expect(low.isFocus).toBe(false);
  });

  it('keeps the focus system under its neighbour cap at the deep tier', () => {
    const deep = planExpansions(
      input(5, { projection: createProjection({ x: 195, y: 422, scale: 5 }) })
    );
    const sol = deep.find((p) => p.node.id === 'sol');
    expect(sol?.isFocus).toBe(true);
    expect(sol?.unitPx).toBeCloseTo(neighbourOrbitCap(2.2, 3.5, sol?.layout.extent ?? 1));
    expect(deep.filter((p) => p.isFocus)).toHaveLength(1);
  });

  it('keeps a neighbour-capped system the same size as it crosses into the deep tier', () => {
    const unitAt = (zoom: number) =>
      planExpansions(
        input(zoom, { projection: createProjection({ x: 195, y: 422, scale: zoom }) })
      ).find((p) => p.node.id === 'sol')?.unitPx ?? NaN;
    expect(unitAt(3.5)).toBeLessThanOrEqual(unitAt(3.3) * 1.1);
    expect(unitAt(3.5)).toBeGreaterThan(0);
  });

  it('holds the orbit art at its deep-tier size as zoom grows past the deep breakpoint', () => {
    const at = (zoom: number) => {
      const projection = createProjection({
        x: VIEWPORT.width / 2,
        y: VIEWPORT.height / 2,
        scale: zoom,
      });
      return planExpansions(input(zoom, { projection })).find((p) => p.node.id === 'sol');
    };
    const atBreakpoint = at(3.5);
    for (const zoom of [4.1, 6, 10]) {
      const sol = at(zoom);
      expect(sol?.isFocus).toBe(true);
      expect(sol?.unitPx).toBeCloseTo(atBreakpoint?.unitPx ?? NaN);
      expect(sol?.center.x).toBeCloseTo(VIEWPORT.width / 2);
    }
  });

  it('never sizes a body outside its clamped band', () => {
    expect(bodyScaleFor(0.01)).toBe(0.5);
    expect(bodyScaleFor(100)).toBe(1.5);
    expect(bodyRadiusPx(false, 1)).toBeGreaterThan(bodyRadiusPx(true, 1));
  });
});

describe('planExpansions on a small map', () => {
  const planet = (bodyId: string, x: number, y = 0): OrbitPlacement => ({
    bodyId,
    parentBodyId: null,
    ringRadius: Math.hypot(x, y),
    ringRatio: 1,
    angle: 0,
    x,
    y,
  });
  /** A moon `ring` layout units from `parent`, straight out along +x. */
  const moon = (bodyId: string, parent: OrbitPlacement, ring: number): OrbitPlacement => ({
    bodyId,
    parentBodyId: parent.bodyId,
    ringRadius: ring,
    ringRatio: 1,
    angle: 0,
    x: parent.x + ring,
    y: parent.y,
  });
  const layoutOf = (placements: readonly OrbitPlacement[]): SystemOrbitLayout => ({
    placements,
    extent: Math.max(600, ...placements.map((p) => Math.hypot(p.x, p.y))),
  });
  const SQUARE = { width: 400, height: 400 };
  const FILL_PX = 160;
  const MOON_RING_PX = 48;

  /** Sol at the deep tier with a hand-made layout and a neighbour far enough to never cap it. */
  function planSol(placements: readonly OrbitPlacement[], viewport = SQUARE, panX = 200) {
    const planned = planExpansions(
      input(3.5, {
        layouts: { sol: layoutOf(placements), far: layoutOf([planet('far-a', 100)]) },
        nearestLY: { sol: 1e6, far: 1e6 },
        projection: createProjection({ x: panX, y: 200, scale: 3.5 }),
        viewport,
      })
    ).find((p) => p.node.id === 'sol');
    if (!planned) throw new Error('sol was not expanded');
    return planned;
  }
  const solUnit = (...args: Parameters<typeof planSol>) => planSol(...args).unitPx;

  it('pulls the innermost planet onto the map when its full-size orbit would be off screen', () => {
    expect(solUnit([planet('p', 800)])).toBeCloseTo(FILL_PX / 800);
  });

  it('measures a planet above or below the star against the map height', () => {
    expect(solUnit([planet('p', 0, 800)], { width: 400, height: 200 })).toBeCloseTo(80 / 800);
  });

  it('leaves room around the planet for its moon ring', () => {
    const p = planet('p', 100);
    expect(solUnit([p, moon('m', p, 50)])).toBeCloseTo((FILL_PX - MOON_RING_PX) / 100);
  });

  it('judges only the innermost planet and its own moons', () => {
    const outer = planet('outer', 5000);
    const unit = solUnit([outer, moon('outer-moon', outer, 200), planet('inner', 100)]);
    expect(unit).toBeCloseTo(1.25);
  });

  it('keeps full size on a map the system already fits', () => {
    expect(solUnit([planet('p', 800)], { width: 4000, height: 4000 })).toBeCloseTo(1.25);
  });

  it('leaves a system with no planet at its full size', () => {
    expect(solUnit([])).toBeCloseTo(1.25);
  });

  it('never resizes orbits while the map is panned', () => {
    const placements = [planet('p', 800)];
    expect(solUnit(placements, SQUARE, 120)).toBeCloseTo(solUnit(placements, SQUARE, 260));
  });

  describe('moon rings', () => {
    it('keep a moon at least 48px from its planet when the planet scale would crowd it', () => {
      const p = planet('p', 800);
      const m = moon('m', p, 87);
      const plan = planSol([p, m]);
      const gap = Math.hypot(
        bodyOffsetPx(plan, m).x - bodyOffsetPx(plan, p).x,
        bodyOffsetPx(plan, m).y - bodyOffsetPx(plan, p).y
      );
      expect(plan.moonUnitPx).toBeGreaterThan(plan.unitPx);
      expect(gap).toBeCloseTo(MOON_RING_PX);
    });

    it('follow the planet scale when moons already have room', () => {
      const p = planet('p', 100);
      const plan = planSol([p, moon('m', p, 200)]);
      expect(plan.moonUnitPx).toBeCloseTo(plan.unitPx);
    });

    it('are the planet scale when a system has no moons', () => {
      const plan = planSol([planet('p', 800)]);
      expect(plan.moonUnitPx).toBe(plan.unitPx);
    });
  });
});

describe('bodyOffsetPx', () => {
  it('places a planet by the planet scale and a moon around its planet by the moon scale', () => {
    const p: OrbitPlacement = {
      bodyId: 'p',
      parentBodyId: null,
      ringRadius: 100,
      ringRatio: 1,
      angle: 0,
      x: 100,
      y: 0,
    };
    const m: OrbitPlacement = { ...p, bodyId: 'm', parentBodyId: 'p', ringRadius: 10, x: 110 };
    const planned = { layout: { placements: [p, m], extent: 110 }, unitPx: 2, moonUnitPx: 5 };
    expect(bodyOffsetPx(planned, p)).toEqual({ x: 200, y: 0 });
    expect(bodyOffsetPx(planned, m)).toEqual({ x: 250, y: 0 });
  });

  it('treats a moon whose planet is missing as a planet', () => {
    const orphan: OrbitPlacement = {
      bodyId: 'm',
      parentBodyId: 'gone',
      ringRadius: 10,
      ringRatio: 1,
      angle: 0,
      x: 30,
      y: 40,
    };
    const planned = { layout: { placements: [orphan], extent: 50 }, unitPx: 2, moonUnitPx: 5 };
    expect(bodyOffsetPx(planned, orphan)).toEqual({ x: 60, y: 80 });
  });
});

describe('planReadouts', () => {
  const deepInput = () => input(4, { projection: createProjection({ x: 195, y: 422, scale: 4 }) });

  it('keeps the focus port first and never keeps two overlapping blocks', () => {
    const planned = planExpansions(deepInput());
    const kept = planReadouts(planned, deepInput().systems, VIEWPORT);
    expect(kept.has('port:sol')).toBe(true);
    expect([...kept].every((id) => id.startsWith('port:') || id.startsWith('body:'))).toBe(true);
  });

  it('is empty when nothing is expanded', () => {
    expect(planReadouts([], {}, VIEWPORT).size).toBe(0);
  });

  it('draws no port block for a system that is not the focus', () => {
    const planned = planExpansions(input(2));
    expect(planReadouts(planned, input(2).systems, VIEWPORT).has('port:sol')).toBe(false);
  });
});
