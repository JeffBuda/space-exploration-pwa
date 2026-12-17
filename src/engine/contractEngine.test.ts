/**
 * Job Board catalog + fog-of-war selector tests. States are deep-frozen so any
 * mutation in the generator or selector throws.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { ContractListing } from './gameStateMachine.types';
import {
  contractTitle,
  distanceTierForHops,
  generatePortContractCatalog,
  getAvailableContractsForPort,
  getContractRoutes,
} from './contractEngine';
import { PASSENGER_FIRST_NAMES, PASSENGER_LAST_NAMES } from './contractNames';
import { SCIENTIST_SURNAMES } from './codexNaming';
import { getDirectNeighborIds, getEdgeTravelMetrics } from './starMapDiscovery';
import { findShortestPath } from './routeEngine';
import { getElementBySymbol } from '@/lib/game';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';

const SEED = '89';
const WORLD = createInitialGameState(SEED);
const allIds = Object.keys(WORLD.universeNodes);

const MIN = 60,
  HR = 3600,
  DAY = 86400;
/** Offered wall-clock windows (null = no deadline) with their expected pricing profile. */
const PROFILES = [
  { seconds: 5 * MIN, bucket: 'sprint', urgency: 1.8, rate: 0.4 },
  { seconds: 15 * MIN, bucket: 'sprint', urgency: 1.7, rate: 0.38 },
  { seconds: 20 * MIN, bucket: 'sprint', urgency: 1.6, rate: 0.36 },
  { seconds: 30 * MIN, bucket: 'sprint', urgency: 1.5, rate: 0.34 },
  { seconds: 45 * MIN, bucket: 'sprint', urgency: 1.4, rate: 0.32 },
  { seconds: 2 * HR, bucket: 'session', urgency: 1.3, rate: 0.28 },
  { seconds: 4 * HR, bucket: 'session', urgency: 1.25, rate: 0.26 },
  { seconds: 6 * HR, bucket: 'session', urgency: 1.2, rate: 0.24 },
  { seconds: 8 * HR, bucket: 'session', urgency: 1.15, rate: 0.22 },
  { seconds: 10 * HR, bucket: 'session', urgency: 1.12, rate: 0.2 },
  { seconds: 12 * HR, bucket: 'session', urgency: 1.1, rate: 0.18 },
  { seconds: DAY, bucket: 'multi_day', urgency: 1.08, rate: 0.16 },
  { seconds: 3 * DAY, bucket: 'multi_day', urgency: 1.05, rate: 0.14 },
  { seconds: 5 * DAY, bucket: 'multi_day', urgency: 1.02, rate: 0.12 },
  { seconds: 7 * DAY, bucket: 'multi_day', urgency: 1, rate: 0.11 },
  { seconds: null, bucket: 'untimed', urgency: 1, rate: 0.1 },
] as const;
const profileOf = (seconds: number | null) => PROFILES.find((p) => p.seconds === seconds);
const baseBid = (hops: number) => Math.round(150 * Math.pow(hops, 1.35));

function baselineSeconds(world: GameState, from: string, to: string): number {
  const path = findShortestPath(world.universeEdges, from, to) ?? [];
  return path.slice(1).reduce((sum, next, i) => {
    const edge = world.universeEdges.find(
      (e) =>
        (e.sourceId === path[i] && e.targetId === next) ||
        (e.sourceId === next && e.targetId === path[i])
    );
    return sum + Math.max(1, Math.round(edge?.distanceLY ?? 0)) * 60;
  }, 0);
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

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

  it('offers 20 contracts at Sol: 7 local, 7 mid-range, 6 epic with unique ids', () => {
    expect(sol).toHaveLength(20);
    expect(byTier(sol, 'local')).toHaveLength(7);
    expect(byTier(sol, 'mid_range')).toHaveLength(7);
    expect(byTier(sol, 'epic')).toHaveLength(6);
    expect(new Set(sol.map((c) => c.id)).size).toBe(20);
  });

  it('guarantees >= 3 local contracts aimed at 1-hop neighbor Starports, wherever one exists', () => {
    let portsWithNeighborPort = 0;
    for (const id of portIds(WORLD)) {
      const neighborPorts = getDirectNeighborIds(id, WORLD.universeEdges).filter(
        (n) => WORLD.universeNodes[n].hasSpaceport
      );
      if (neighborPorts.length === 0) continue;
      portsWithNeighborPort += 1;
      const direct = generatePortContractCatalog(WORLD, id).filter(
        (c) => c.hopCount === 1 && neighborPorts.includes(c.destinationSystemId)
      );
      expect(direct.length, `${id} direct-neighbor contracts`).toBeGreaterThanOrEqual(3);
    }
    expect(portsWithNeighborPort).toBeGreaterThan(0);
  });

  it('starts and ends every contract at a Starport, across many seeds', () => {
    for (const seed of [SEED, 'job-board-seed', 'sol-prime-001', '53', '136', '2', '361']) {
      const world = createInitialGameState(seed);
      for (const id of portIds(world)) {
        for (const c of generatePortContractCatalog(world, id)) {
          expect(world.universeNodes[c.originSystemId].hasSpaceport, `${seed} ${c.id} origin`).toBe(
            true
          );
          expect(
            world.universeNodes[c.destinationSystemId].hasSpaceport,
            `${seed} ${c.id} destination`
          ).toBe(true);
        }
      }
    }
  });

  it('refills tiers that hold no Starport so every port with a peer still offers 20', () => {
    for (const seed of ['53', '2', '187', '272', 'sol-prime-001']) {
      const world = createInitialGameState(seed);
      for (const id of portIds(world)) {
        const catalog = generatePortContractCatalog(world, id);
        expect(catalog, `${seed} ${id}`).toHaveLength(20);
        expect(new Set(catalog.map((c) => c.id)).size).toBe(20);
      }
    }
  });

  it('offers nothing when the origin is the only Starport in the sector', () => {
    const seeded = createInitialGameState('136');
    const world = {
      ...seeded,
      universeNodes: Object.fromEntries(
        Object.values(seeded.universeNodes).map((node) => [
          node.id,
          node.id === 'sol' ? node : { ...node, hasSpaceport: false },
        ])
      ),
    };
    expect(portIds(world)).toEqual(['sol']);
    expect(generatePortContractCatalog(world, 'sol')).toEqual([]);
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

  it('only offers listed windows, each bucketed correctly, and spans every bucket at Sol', () => {
    for (const id of portIds(WORLD)) {
      for (const c of generatePortContractCatalog(WORLD, id)) {
        const profile = profileOf(c.timeLimitSeconds);
        expect(profile, `${c.id} window ${c.timeLimitSeconds}`).toBeDefined();
        expect(c.deadlineBucket).toBe(profile?.bucket);
      }
    }
    const buckets = new Set(sol.map((c) => c.deadlineBucket));
    expect([...buckets].sort()).toEqual(['multi_day', 'session', 'sprint', 'untimed']);
  });

  it('offers every window the shortest lane can beat, plus No deadline, somewhere across the starports', () => {
    const shortestLaneSeconds = Math.min(
      ...WORLD.universeEdges.map((e) => getEdgeTravelMetrics(e.distanceLY).durationSeconds)
    );
    const offered = new Set(
      portIds(WORLD)
        .flatMap((id) => generatePortContractCatalog(WORLD, id))
        .map((c) => c.timeLimitSeconds)
    );
    const beatable = PROFILES.filter(
      (p) => p.seconds === null || p.seconds >= shortestLaneSeconds * 1.1
    );
    expect(beatable.length).toBeGreaterThan(0);
    for (const profile of beatable)
      expect(offered.has(profile.seconds), `${profile.seconds}`).toBe(true);
  });

  it('never offers a window shorter than its route can be flown (10% slack)', () => {
    for (const id of portIds(WORLD)) {
      for (const c of generatePortContractCatalog(WORLD, id)) {
        if (c.timeLimitSeconds === null) continue;
        const baseline = baselineSeconds(WORLD, id, c.destinationSystemId);
        expect(c.timeLimitSeconds).toBeGreaterThanOrEqual(baseline * 1.1);
      }
    }
  });

  it('prices both axes: whole-credit bids from hop count x urgency, deposits >= 1 on EVERY contract', () => {
    for (const id of portIds(WORLD)) {
      for (const c of generatePortContractCatalog(WORLD, id)) {
        const profile = profileOf(c.timeLimitSeconds);
        const centre = baseBid(c.hopCount) * (profile?.urgency ?? 1);
        expect(Number.isInteger(c.bidCredits)).toBe(true);
        expect(c.bidCredits).toBeGreaterThanOrEqual(Math.floor(centre * 0.9));
        expect(c.bidCredits).toBeLessThanOrEqual(Math.ceil(centre * 1.1));
        expect(Number.isInteger(c.depositCredits)).toBe(true);
        expect(c.depositCredits).toBeGreaterThanOrEqual(1);
        expect(c.depositCredits).toBe(Math.max(1, Math.round(c.bidCredits * (profile?.rate ?? 0))));
      }
    }
  });

  it('pays more for more hops and for tighter windows', () => {
    const all = portIds(WORLD).flatMap((id) => generatePortContractCatalog(WORLD, id));
    const perHop = (c: ContractListing) => c.bidCredits / baseBid(c.hopCount);
    const bucketMean = (bucket: ContractListing['deadlineBucket']) =>
      mean(all.filter((c) => c.deadlineBucket === bucket).map(perHop));
    expect(bucketMean('sprint')).toBeGreaterThan(bucketMean('session'));
    expect(bucketMean('session')).toBeGreaterThan(bucketMean('multi_day'));
    expect(bucketMean('multi_day')).toBeGreaterThan(bucketMean('untimed') * 0.99);
    const far = all.filter((c) => c.hopCount >= 6);
    const near = all.filter((c) => c.hopCount === 1);
    expect(far.length).toBeGreaterThan(0);
    expect(mean(far.map((c) => c.bidCredits))).toBeGreaterThan(
      mean(near.map((c) => c.bidCredits)) * 4
    );
  });

  it('keeps long untimed / multi-day hauls lucrative with a proportionate deposit', () => {
    const all = portIds(WORLD).flatMap((id) => generatePortContractCatalog(WORLD, id));
    const longHaul = all.filter(
      (c) => c.hopCount >= 5 && c.deadlineBucket !== 'sprint' && c.deadlineBucket !== 'session'
    );
    const quickSprint = all.filter((c) => c.hopCount <= 2 && c.deadlineBucket === 'sprint');
    expect(longHaul.length).toBeGreaterThan(0);
    expect(quickSprint.length).toBeGreaterThan(0);
    expect(Math.min(...longHaul.map((c) => c.bidCredits))).toBeGreaterThan(
      Math.max(...quickSprint.map((c) => c.bidCredits))
    );
    for (const c of longHaul) expect(c.depositCredits).toBeGreaterThan(50);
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

describe('getAvailableContractsForPort (fog of war)', () => {
  const start = deepFreeze(createInitialGameState(SEED));

  it('at game start exposes only contracts to revealed, routable neighbors of Sol', () => {
    const jobs = getAvailableContractsForPort(start, 'sol');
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
    const exposed = new Set(getAvailableContractsForPort(start, 'sol').map((job) => job.id));
    for (const contract of hidden) expect(exposed.has(contract.id)).toBe(false);
  });

  it('hides a revealed destination whose lane to the port has not been charted', () => {
    // Reveal a far system without scanning anything near it: revealed, but not routable.
    const far = generatePortContractCatalog(start, 'sol').find((c) => c.hopCount >= 3);
    const state: GameState = {
      ...start,
      revealedNodeIds: [...start.revealedNodeIds, far?.destinationSystemId ?? ''],
    };
    expect(getAvailableContractsForPort(state, 'sol').some((job) => job.id === far?.id)).toBe(
      false
    );
  });

  it('progressively unlocks deeper contracts, up to epic, as the route is charted', () => {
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
      unlocked.push(getAvailableContractsForPort(state, 'sol').length);
    }
    expect(unlocked[unlocked.length - 1]).toBeGreaterThan(unlocked[0]);
    const finalListings = getAvailableContractsForPort(state, 'sol');
    expect(finalListings.some((j) => j.id === epic?.id)).toBe(true);
    expect(new Set(finalListings.map((j) => j.distanceTier)).has('epic')).toBe(true);
  });

  it('omits contracts that are already active', () => {
    const [first] = getAvailableContractsForPort(start, 'sol');
    const holding: GameState = {
      ...start,
      activeContracts: [{ ...first, acceptedAtElapsedSeconds: 0, remainingSeconds: 100 }],
    };
    expect(getAvailableContractsForPort(holding, 'sol').some((job) => job.id === first.id)).toBe(
      false
    );
  });

  it('returns an empty board for a system without a Spaceport', () => {
    const noPort = allIds.find((id) => !start.universeNodes[id].hasSpaceport) ?? '';
    expect(getAvailableContractsForPort(start, noPort)).toEqual([]);
  });
});

describe('getContractRoutes', () => {
  const start = deepFreeze(createInitialGameState(SEED));

  it('lists every system from the port to each destination, endpoints included', () => {
    const jobs = getAvailableContractsForPort(start, 'sol');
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
