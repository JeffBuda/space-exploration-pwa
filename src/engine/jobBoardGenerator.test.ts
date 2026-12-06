/**
 * Job Board catalog + fog-of-war selector tests. States are deep-frozen so any
 * mutation in the generator or selector throws.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState, gameReducer, type GameState } from './gameStateMachine';
import type { ContractListing } from './gameStateMachine.types';
import {
  PASSENGER_FIRST_NAMES,
  PASSENGER_LAST_NAMES,
  contractTitle,
  distanceTierForHops,
  generatePortContractCatalog,
  getAvailableJobsForPort,
  getContractRoutes,
} from './jobBoardGenerator';
import { SCIENTIST_SURNAMES } from './codexNaming';
import { getDirectNeighborIds } from './starMapDiscovery';
import { findShortestPath } from './routeEngine';
import { getElementBySymbol } from '@/lib/game';
import { deepFreeze } from '@/test/deepFreeze';

const SEED = 'job-board-seed';
const WORLD = createInitialGameState(SEED);
const allIds = Object.keys(WORLD.universeNodes);

const BID_RANGE = {
  local: [150, 450],
  mid_range: [500, 1200],
  epic: [1500, 4500],
} as const;
const DEPOSIT_RATE = { standard: 0.1, priority: 0.25, rush: 0.4 } as const;

function portIds(world: GameState): string[] {
  return Object.values(world.universeNodes)
    .filter((node) => node.hasSpaceport)
    .map((node) => node.id);
}

function byTier(catalog: readonly ContractListing[], tier: ContractListing['distanceTier']) {
  return catalog.filter((contract) => contract.distanceTier === tier);
}

describe('generatePortContractCatalog', () => {
  const sol = generatePortContractCatalog(WORLD, 'sol');

  it('is deterministic for a seed + system and differs between ports', () => {
    expect(generatePortContractCatalog(createInitialGameState(SEED), 'sol')).toEqual(sol);
    const other = portIds(WORLD).find((id) => id !== 'sol');
    expect(other).toBeDefined();
    expect(generatePortContractCatalog(WORLD, other ?? '')).not.toEqual(sol);
  });

  it('depends on the run seed', () => {
    const elsewhere = generatePortContractCatalog(createInitialGameState('another-seed'), 'sol');
    expect(elsewhere.map((c) => c.id)).toEqual(sol.map((c) => c.id));
    expect(elsewhere).not.toEqual(sol);
  });

  it('returns nothing for a system without a Spaceport (or an unknown one)', () => {
    const noPort = allIds.find((id) => !WORLD.universeNodes[id].hasSpaceport) ?? '';
    expect(generatePortContractCatalog(WORLD, noPort)).toEqual([]);
    expect(generatePortContractCatalog(WORLD, 'no-such-system')).toEqual([]);
  });

  it('offers 14 contracts at Sol: 5 local, 5 mid-range, 4 epic with unique ids', () => {
    expect(sol).toHaveLength(14);
    expect(byTier(sol, 'local')).toHaveLength(5);
    expect(byTier(sol, 'mid_range')).toHaveLength(5);
    expect(byTier(sol, 'epic')).toHaveLength(4);
    expect(new Set(sol.map((c) => c.id)).size).toBe(14);
  });

  it('guarantees >= 3 local contracts aimed at 1-hop direct neighbors, at every port', () => {
    for (const id of portIds(WORLD)) {
      const neighbors = getDirectNeighborIds(id, WORLD.universeEdges);
      const direct = generatePortContractCatalog(WORLD, id).filter(
        (c) => c.hopCount === 1 && neighbors.includes(c.destinationSystemId)
      );
      expect(direct.length, `${id} direct-neighbor contracts`).toBeGreaterThanOrEqual(3);
    }
  });

  it('ties distance tier to hop count and never targets the origin', () => {
    for (const id of portIds(WORLD)) {
      for (const c of generatePortContractCatalog(WORLD, id)) {
        expect(c.distanceTier).toBe(distanceTierForHops(c.hopCount));
        expect(c.originSystemId).toBe(id);
        expect(c.destinationSystemId).not.toBe(id);
        expect(WORLD.universeNodes[c.destinationSystemId]).toBeDefined();
      }
    }
  });

  it('prices contracts as whole credits inside the tier window with 10/25/40% deposits', () => {
    for (const c of sol) {
      const [low, high] = BID_RANGE[c.distanceTier];
      expect(Number.isInteger(c.bidCredits)).toBe(true);
      expect(c.bidCredits).toBeGreaterThanOrEqual(low);
      expect(c.bidCredits).toBeLessThanOrEqual(high);
      expect(Number.isInteger(c.depositCredits)).toBe(true);
      expect(c.depositCredits).toBe(Math.round(c.bidCredits * DEPOSIT_RATE[c.riskTier]));
    }
  });

  it('scales the time limit from the shortest-path travel time by risk tier', () => {
    const rank = { standard: 1.8, priority: 1.2, rush: 0.95 } as const;
    for (const c of sol) {
      const path = findShortestPath(WORLD.universeEdges, 'sol', c.destinationSystemId) ?? [];
      const baseline = path.slice(1).reduce((sum, to, i) => {
        const from = path[i];
        const edge = WORLD.universeEdges.find(
          (e) =>
            (e.sourceId === from && e.targetId === to) || (e.sourceId === to && e.targetId === from)
        );
        return sum + Math.max(1, Math.round(((edge?.distanceLY ?? 0) * 60) / 60)) * 60;
      }, 0);
      expect(c.timeLimitSeconds).toBe(Math.round(baseline * rank[c.riskTier]));
    }
  });

  it('names passengers procedurally (never a Star Codex surname) and supplies real elements', () => {
    const surnames: readonly string[] = SCIENTIST_SURNAMES;
    expect(PASSENGER_LAST_NAMES.some((name) => surnames.includes(name))).toBe(false);
    for (const id of portIds(WORLD)) {
      for (const c of generatePortContractCatalog(WORLD, id)) {
        if (c.kind === 'passenger') {
          const [first, last] = (c.passengerName ?? '').split(' ');
          expect(PASSENGER_FIRST_NAMES as readonly string[]).toContain(first);
          expect(PASSENGER_LAST_NAMES as readonly string[]).toContain(last);
          expect(c.elementSymbol).toBeUndefined();
        } else {
          expect(getElementBySymbol(c.elementSymbol ?? '')).toBeDefined();
          expect(Number.isInteger(c.elementQuantity)).toBe(true);
          expect(c.elementQuantity).toBeGreaterThanOrEqual(1);
          expect(c.passengerName).toBeUndefined();
        }
      }
    }
  });

  it('titles a contract by passenger name or "{qty} {Symbol}"', () => {
    expect(contractTitle({ kind: 'passenger', passengerName: 'Amara Okafor' })).toBe(
      'Amara Okafor'
    );
    expect(contractTitle({ kind: 'element_supply', elementSymbol: 'Fe', elementQuantity: 7 })).toBe(
      '7 Fe'
    );
    expect(contractTitle({ kind: 'passenger' })).toBe('Passenger');
    expect(contractTitle({ kind: 'element_supply' })).toBe('0');
  });

  it('does not mutate a deep-frozen universe', () => {
    expect(() =>
      generatePortContractCatalog(deepFreeze(createInitialGameState(SEED)), 'sol')
    ).not.toThrow();
  });
});

describe('getAvailableJobsForPort (fog of war)', () => {
  const start = deepFreeze(createInitialGameState(SEED));

  it('at game start exposes only contracts to revealed, routable neighbors of Sol', () => {
    const jobs = getAvailableJobsForPort(start, 'sol');
    expect(jobs.length).toBeGreaterThanOrEqual(3);
    for (const job of jobs) {
      expect(start.revealedNodeIds).toContain(job.destinationSystemId);
      expect(job.hopCount).toBe(1);
      expect(job.distanceTier).toBe('local');
    }
  });

  it('never leaks an undiscovered destination into the listings', () => {
    const catalog = generatePortContractCatalog(start, 'sol');
    const hidden = catalog.filter((c) => !start.revealedNodeIds.includes(c.destinationSystemId));
    expect(hidden.length).toBeGreaterThan(0);
    const exposed = new Set(getAvailableJobsForPort(start, 'sol').map((job) => job.id));
    for (const contract of hidden) expect(exposed.has(contract.id)).toBe(false);
  });

  it('hides a revealed destination whose lane to the port has not been charted', () => {
    // Reveal a far system without scanning anything near it: revealed, but not routable.
    const far = generatePortContractCatalog(start, 'sol').find((c) => c.hopCount >= 3);
    const state: GameState = {
      ...start,
      revealedNodeIds: [...start.revealedNodeIds, far?.destinationSystemId ?? ''],
    };
    expect(getAvailableJobsForPort(state, 'sol').some((job) => job.id === far?.id)).toBe(false);
  });

  it('progressively unlocks mid-range and epic contracts as systems are scanned', () => {
    const catalog = generatePortContractCatalog(start, 'sol');
    const epic = catalog.find((c) => c.distanceTier === 'epic');
    const path =
      findShortestPath(start.universeEdges, 'sol', epic?.destinationSystemId ?? '') ?? [];
    expect(path.length).toBeGreaterThan(5);

    let state: GameState = start;
    const unlocked: number[] = [];
    for (const nodeId of path.slice(1)) {
      // Arrive (reveals the system) then scan it (charts its lanes and reveals neighbors).
      state = gameReducer(
        { ...state, currentLocationId: nodeId, currentEnergy: 100, gamePhase: 'STAR_SYSTEM_HUB' },
        { type: 'SCAN_CURRENT_SYSTEM' }
      );
      unlocked.push(getAvailableJobsForPort(state, 'sol').length);
    }
    expect(unlocked[unlocked.length - 1]).toBeGreaterThan(unlocked[0]);
    const finalTiers = new Set(getAvailableJobsForPort(state, 'sol').map((j) => j.distanceTier));
    expect(finalTiers.has('mid_range')).toBe(true);
    expect(finalTiers.has('epic')).toBe(true);
  });

  it('omits contracts that are already active', () => {
    const [first] = getAvailableJobsForPort(start, 'sol');
    const holding: GameState = {
      ...start,
      activeContracts: [{ ...first, acceptedAtElapsedSeconds: 0, remainingSeconds: 100 }],
    };
    expect(getAvailableJobsForPort(holding, 'sol').some((job) => job.id === first.id)).toBe(false);
  });

  it('returns an empty board for a system without a Spaceport', () => {
    const noPort = allIds.find((id) => !start.universeNodes[id].hasSpaceport) ?? '';
    expect(getAvailableJobsForPort(start, noPort)).toEqual([]);
  });
});

describe('getContractRoutes', () => {
  const start = deepFreeze(createInitialGameState(SEED));

  it('lists every system from the port to each destination, endpoints included', () => {
    const jobs = getAvailableJobsForPort(start, 'sol');
    const routes = getContractRoutes(start, jobs);
    expect(Object.keys(routes).sort()).toEqual(jobs.map((job) => job.id).sort());
    for (const job of jobs) {
      const path = routes[job.id];
      expect(path[0]).toBe('sol');
      expect(path.at(-1)).toBe(job.destinationSystemId);
      expect(path).toHaveLength(job.hopCount + 1);
    }
  });

  it('omits a listing whose destination has no charted route', () => {
    const far = generatePortContractCatalog(start, 'sol').find((c) => c.hopCount >= 3);
    expect(far).toBeDefined();
    expect(getContractRoutes(start, far ? [far] : [])).toEqual({});
  });
});
