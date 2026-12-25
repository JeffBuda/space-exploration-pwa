import { describe, expect, it } from 'vitest';
import { layoutSystemOrbits } from '@/engine/systemOrbitLayout';
import type { StarNode } from '@/engine/mapTypes';
import { bodyDetail, richSystem, systemDetail } from '@/test/mapDetailFixture';
import {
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
