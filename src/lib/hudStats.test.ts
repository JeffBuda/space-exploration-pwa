import { describe, expect, it } from 'vitest';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { cycleDurationForRarity, getElementBySymbol } from '@/lib/game';
import { resolveHudStats, type HudStatsState } from './hudStats';

function make(overrides: Partial<HudStatsState> = {}): HudStatsState {
  return {
    gamePhase: 'STAR_SYSTEM_HUB',
    minigames: INITIAL_MINIGAMES,
    activeRoute: [],
    routeLegsDone: 0,
    activeHop: null,
    activeContracts: [],
    cargo: {},
    currentLocationId: 'sol',
    universeNodes: {
      sol: { id: 'sol', name: 'Sol' },
      a: { id: 'a', name: 'Alpha' },
      b: { id: 'b', name: 'Beta' },
    } as unknown as HudStatsState['universeNodes'],
    miningElement: null,
    miningProgressSeconds: 0,
    discoveredElementIds: [],
    probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
    currentEnergy: 58,
    maxEnergy: 100,
    pendingMaintenanceCredits: 0,
    hourlyRemainderSeconds: 0,
    ...overrides,
  };
}

const HOP = { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 5, energyCost: 3 };

describe('resolveHudStats', () => {
  it('counts held contracts', () => {
    const contracts = [{ id: 'j1' }, { id: 'j2' }] as unknown as HudStatsState['activeContracts'];
    expect(resolveHudStats(make({ activeContracts: contracts })).contractCount).toBe(2);
    expect(resolveHudStats(make()).contractCount).toBe(0);
  });

  it('reports capacity and whole seconds until energy is full', () => {
    const stats = resolveHudStats(make({ currentEnergy: 58, maxEnergy: 100 }));
    expect(stats.maxEnergy).toBe(100);
    expect(stats.timeToFullSeconds).toBe(42 * 60);
    expect(resolveHudStats(make({ currentEnergy: 100 })).timeToFullSeconds).toBe(0);
  });

  it('reports the leg being flown (1-based) of the total remaining + flown', () => {
    const first = resolveHudStats(make({ activeRoute: ['c', 'd'], activeHop: HOP }));
    expect(first.routeLeg).toEqual({ current: 1, total: 3 });
    const second = resolveHudStats(make({ activeRoute: ['d'], routeLegsDone: 1, activeHop: HOP }));
    expect(second.routeLeg).toEqual({ current: 2, total: 3 });
  });

  it('keeps showing the next leg while parked mid-route, but not for an unlaunched route', () => {
    expect(resolveHudStats(make({ activeRoute: ['c'], routeLegsDone: 2 })).routeLeg).toEqual({
      current: 3,
      total: 3,
    });
    expect(resolveHudStats(make({ activeRoute: ['b', 'c'] })).routeLeg).toBeUndefined();
    expect(resolveHudStats(make()).routeLeg).toBeUndefined();
  });

  it('tolerates saves from before routeLegsDone existed', () => {
    const legacy = make({ activeRoute: [], activeHop: HOP, routeLegsDone: undefined });
    expect(resolveHudStats(legacy).routeLeg).toEqual({ current: 1, total: 1 });
  });

  it('surfaces the body name only in phases where the ship is at that body', () => {
    for (const phase of ['ORBITING_BODY', 'LANDED_MINING']) {
      expect(resolveHudStats(make({ gamePhase: phase as never }), 'Kepler b').bodyName).toBe(
        'Kepler b'
      );
    }
    expect(resolveHudStats(make(), 'Kepler b').bodyName).toBeUndefined();
    expect(
      resolveHudStats(make({ gamePhase: 'SPACEPORT_WELCOME' }), 'Kepler b').bodyName
    ).toBeUndefined();
  });

  it('summarises the plotted route: current system, stops left, final destination', () => {
    expect(resolveHudStats(make({ activeRoute: ['a', 'b'] })).routeSynopsis).toEqual({
      fromName: 'Sol',
      stops: 2,
      destinationName: 'Beta',
    });
    expect(resolveHudStats(make()).routeSynopsis).toBeUndefined();
  });

  it('falls back to the raw id for a system it cannot name', () => {
    expect(resolveHudStats(make({ activeRoute: ['mystery'] })).routeSynopsis?.destinationName).toBe(
      'mystery'
    );
  });

  it('reports the element being mined and the whole percent of its cycle', () => {
    const mining = make({ gamePhase: 'LANDED_MINING', miningElement: 'Fe' });
    const cycle = cycleDurationForRarity(getElementBySymbol('Fe')?.rarity ?? 'common');
    expect(resolveHudStats(mining).mining).toMatchObject({
      symbol: 'Fe',
      name: 'Iron',
      percent: 0,
    });
    const half = resolveHudStats({ ...mining, miningProgressSeconds: cycle / 2 }).mining;
    expect(half?.percent).toBe(50);
    const over = resolveHudStats({ ...mining, miningProgressSeconds: cycle * 3 }).mining;
    expect(over?.percent).toBe(99);
  });

  it('shows no mining progress unless landed with an element selected', () => {
    expect(resolveHudStats(make({ miningElement: 'Fe' })).mining).toBeUndefined();
    expect(resolveHudStats(make({ gamePhase: 'LANDED_MINING' })).mining).toBeUndefined();
    expect(
      resolveHudStats(make({ gamePhase: 'LANDED_MINING', miningElement: 'Zz' })).mining
    ).toBeUndefined();
  });

  it('reports Recon probes on board across tiers and aggregate count', () => {
    expect(
      resolveHudStats(make({ probes: { recon_mk1: 3, recon_mk2: 1, recon_mk3: 2 } })).probes
    ).toEqual({
      recon: 6,
      survey: 0,
      recon_mk1: 3,
      recon_mk2: 1,
      recon_mk3: 2,
    });
    expect(resolveHudStats(make()).probes).toEqual({
      recon: 0,
      survey: 0,
      recon_mk1: 0,
      recon_mk2: 0,
      recon_mk3: 0,
    });
  });

  it('reports discovered elements against the whole codex', () => {
    expect(resolveHudStats(make({ discoveredElementIds: [1, 2, 3] })).codex).toEqual({
      discovered: 3,
      total: TOTAL_CODEX_ELEMENTS,
    });
  });
});
