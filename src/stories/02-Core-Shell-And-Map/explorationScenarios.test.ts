import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { planEditModeTap } from '@/lib/knownMap';
import {
  arriveOutward,
  exploreOutward,
  hopTo,
  newlyKnownIds,
  nextOutwardSystem,
  plotPathTo,
  run,
} from './explorationScenarios';

const SEED = 'storybook-sector-2026';
const START: GameState = { ...createInitialGameState(SEED), gamePhase: 'STAR_SYSTEM_HUB' };

function expectFogInvariant(state: GameState): void {
  const known = new Set(state.revealedNodeIds);
  expect(state.scannedSystemIds.every((id) => known.has(id))).toBe(true);
  expect(state.revealedNodeIds.every((id) => id in state.universeNodes)).toBe(true);
}

describe('Star Map exploration scenarios (storybook seed)', () => {
  const corridor = exploreOutward(START, 3);

  it('explores a corridor: 3 systems scanned beyond Sol, standing at the tip', () => {
    expect(corridor.scannedSystemIds).toHaveLength(4);
    expect(corridor.scannedSystemIds).toContain(corridor.currentLocationId);
    expect(corridor.currentLocationId).not.toBe('sol');
    expect(corridor.revealedNodeIds.length).toBeGreaterThan(START.revealedNodeIds.length);
    expectFogInvariant(corridor);
  });

  it('moves strictly outward from Sol and never mutates the input state', () => {
    const before = JSON.stringify(START);
    exploreOutward(START, 3);
    expect(JSON.stringify(START)).toBe(before);
    const dist = (s: GameState) => {
      const n = s.universeNodes[s.currentLocationId];
      return n ? Math.hypot(n.x, n.y) : 0;
    };
    expect(dist(corridor)).toBeGreaterThan(dist(exploreOutward(START, 1)));
  });

  it('rejects a non-adjacent tap, then plots the return route one hop at a time', () => {
    expect(planEditModeTap(corridor, 'sol').actions).toEqual([]);
    const plotted = plotPathTo(corridor, 'sol');
    expect(plotted.activeRoute.length).toBeGreaterThanOrEqual(2);
    expect(plotted.activeRoute[plotted.activeRoute.length - 1]).toBe('sol');
  });

  it('every plotted story route is a contiguous chain anchored at the current location', () => {
    const plotted = plotPathTo(corridor, 'sol');
    expect(plotted.activeRoute).not.toContain(plotted.currentLocationId);
    expect(new Set(plotted.activeRoute).size).toBe(plotted.activeRoute.length);
    const chain = [plotted.currentLocationId, ...plotted.activeRoute];
    for (let i = 0; i < chain.length - 1; i++) {
      const linked = plotted.universeEdges.some(
        (e) =>
          (e.sourceId === chain[i] && e.targetId === chain[i + 1]) ||
          (e.sourceId === chain[i + 1] && e.targetId === chain[i])
      );
      expect(linked, `hop ${i + 1}: ${chain[i]} -> ${chain[i + 1]}`).toBe(true);
    }
  });

  describe('edge-of-the-known-universe sequence', () => {
    const atEdge = arriveOutward(corridor);
    const scanned = run(atEdge, { type: 'SCAN_CURRENT_SYSTEM' });
    const fresh = newlyKnownIds(atEdge, scanned);

    it('1. arrives at an unscanned system whose neighbors are still hidden', () => {
      expect(atEdge.currentLocationId).not.toBe(corridor.currentLocationId);
      expect(atEdge.scannedSystemIds).not.toContain(atEdge.currentLocationId);
      expect(atEdge.revealedNodeIds).toContain(atEdge.currentLocationId);
      expectFogInvariant(atEdge);
    });

    it('2. scanning reveals 1..5 brand-new systems for 5 EN', () => {
      expect(fresh.length).toBeGreaterThanOrEqual(1);
      expect(fresh.length).toBeLessThanOrEqual(5);
      expect(scanned.scannedSystemIds).toContain(atEdge.currentLocationId);
      expect(atEdge.currentEnergy - scanned.currentEnergy).toBe(5);
      expectFogInvariant(scanned);
    });

    it('3. a freshly revealed system can be plotted and hopped to', () => {
      const target = fresh[0];
      expect(target).toBeDefined();
      const { actions } = planEditModeTap(scanned, target);
      expect(run(scanned, ...actions).activeRoute).toEqual([target]);
      expect(hopTo(scanned, target).currentLocationId).toBe(target);
    });

    it('4. the next system is unscanned again, so the loop repeats', () => {
      const next = nextOutwardSystem(scanned);
      expect(next).toBeDefined();
      const arrived = hopTo(scanned, next ?? '');
      expect(arrived.scannedSystemIds).not.toContain(arrived.currentLocationId);
      expectFogInvariant(arrived);
    });
  });
});
