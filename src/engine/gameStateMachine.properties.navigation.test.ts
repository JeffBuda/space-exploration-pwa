/**
 * (I) Navigation and discovery invariants.
 *
 * - `SCAN_CURRENT_SYSTEM` reveals only the current node and its adjacent nodes
 *   (and marks the current node scanned); insufficient energy or an already
 *   scanned node leaves state unchanged.
 * - `CHART_FRONTIER_EDGE` charts only a node that is already revealed, revealing
 *   only that node and its neighbors; an unrevealed node leaves state unchanged.
 * - Plotted route hops are always between adjacent nodes (direct hyperlane
 *   edges); a non-adjacent or unknown node leaves the route untouched.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { type GameState } from './gameStateMachine';
import { findLaneEdge } from './pirates';
import { getDirectNeighborIds, DISCOVERY_CONSTANTS } from './starMapDiscovery';
import { deepFreeze } from '@/test/deepFreeze';
import { hub } from '@/test/gameFixtures';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const HUB_STATE = hub();
const SOL_NEIGHBORS = getDirectNeighborIds('sol', HUB_STATE.universeEdges);

function freshlyRevealed(before: GameState, after: GameState): string[] {
  return after.revealedNodeIds.filter((id) => !before.revealedNodeIds.includes(id));
}

function allowedReveal(target: string): readonly string[] {
  return [target, ...getDirectNeighborIds(target, HUB_STATE.universeEdges)];
}

describe('handleScanCurrentSystem', () => {
  it('reveals only the current node and its adjacent nodes', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 16 }), (index) => {
        const target = SOL_NEIGHBORS[index % SOL_NEIGHBORS.length];
        const state: GameState = deepFreeze({
          ...HUB_STATE,
          currentLocationId: target,
          currentEnergy: 100,
        });
        const scanned = gameReducer(state, { type: 'SCAN_CURRENT_SYSTEM' });
        expect(scanned.scannedSystemIds).toContain(target);
        for (const id of freshlyRevealed(state, scanned)) {
          expect(allowedReveal(target)).toContain(id);
        }
        expect(scanned.currentEnergy).toBe(
          state.currentEnergy - DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST
        );
      }),
      fcOptions
    );
  });

  it('leaves state unchanged when energy is insufficient or the node is already scanned', () => {
    const target = SOL_NEIGHBORS[0];
    const lowEnergy: GameState = deepFreeze({
      ...HUB_STATE,
      currentLocationId: target,
      currentEnergy: 0,
    });
    expect(gameReducer(lowEnergy, { type: 'SCAN_CURRENT_SYSTEM' })).toBe(lowEnergy);

    const withEnergy: GameState = deepFreeze({
      ...HUB_STATE,
      currentLocationId: target,
      currentEnergy: 100,
    });
    const scanned = gameReducer(withEnergy, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(gameReducer(scanned, { type: 'SCAN_CURRENT_SYSTEM' })).toBe(scanned);
  });
});

describe('handleChartFrontierEdge', () => {
  it('charts only a revealed node and reveals only it and its neighbors', () => {
    const target = SOL_NEIGHBORS[0];
    const state: GameState = deepFreeze({
      ...HUB_STATE,
      currentLocationId: target,
      currentEnergy: 100,
    });
    const charted = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: target },
    });
    expect(charted).not.toBe(state);
    expect(charted.scannedSystemIds).toContain(target);
    for (const id of freshlyRevealed(state, charted)) {
      expect(allowedReveal(target)).toContain(id);
    }

    const untouched = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: 'no-such-node' },
    });
    expect(untouched).toBe(state);
  });
});

describe('plotted route hops', () => {
  it('every hop of the active route is a direct hyperlane edge', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 16 }), { maxLength: 8 }), (steps) => {
        let state: GameState = deepFreeze({
          ...HUB_STATE,
          gamePhase: 'STAR_SYSTEM_HUB',
          currentLocationId: 'sol',
          activeRoute: [],
        });
        for (const step of steps) {
          const neighbors = getDirectNeighborIds(state.currentLocationId, state.universeEdges);
          if (neighbors.length === 0) break;
          const target = neighbors[step % neighbors.length];
          state = deepFreeze(
            gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: target } })
          );
          const chain = [state.currentLocationId, ...state.activeRoute];
          for (let k = 1; k < chain.length; k++) {
            expect(
              findLaneEdge(state.universeEdges, chain[k - 1], chain[k]),
              `hop ${chain[k - 1]} -> ${chain[k]}`
            ).toBeDefined();
          }
        }
        const before = state.activeRoute;
        const ignored = gameReducer(state, {
          type: 'PLOT_ROUTE_NODE',
          payload: { nodeId: 'no-such-node' },
        });
        expect(ignored.activeRoute).toEqual(before);
      }),
      fcOptions
    );
  });
});
