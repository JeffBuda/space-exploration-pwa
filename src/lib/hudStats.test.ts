import { describe, expect, it } from 'vitest';
import { resolveHudStats, type HudStatsState } from './hudStats';

function make(overrides: Partial<HudStatsState> = {}): HudStatsState {
  return {
    gamePhase: 'STAR_SYSTEM_HUB',
    activeRoute: [],
    routeLegsDone: 0,
    activeHop: null,
    activeContracts: [],
    cargo: {},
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

  it('counts distinct cargo elements, ignoring empty stacks', () => {
    const stats = resolveHudStats(make({ cargo: { Fe: 10, H: 1, Au: 0 } }));
    expect(stats.cargoElementCount).toBe(2);
  });

  it('reports the leg being flown (1-based) of the total remaining + flown', () => {
    const first = resolveHudStats(make({ activeRoute: ['b', 'c', 'd'], activeHop: HOP }));
    expect(first.routeLeg).toEqual({ current: 1, total: 3 });
    const second = resolveHudStats(
      make({ activeRoute: ['c', 'd'], routeLegsDone: 1, activeHop: HOP })
    );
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
    const legacy = make({ activeRoute: ['b'], activeHop: HOP, routeLegsDone: undefined });
    expect(resolveHudStats(legacy).routeLeg).toEqual({ current: 1, total: 1 });
  });

  it('surfaces the body name only in phases where the ship is at that body', () => {
    for (const phase of ['ORBITING_BODY', 'LANDING_APPROACH', 'LANDED_MINING', 'UNSAFE_RECOVERY']) {
      expect(resolveHudStats(make({ gamePhase: phase as never }), 'Kepler b').bodyName).toBe(
        'Kepler b'
      );
    }
    expect(resolveHudStats(make(), 'Kepler b').bodyName).toBeUndefined();
    expect(
      resolveHudStats(make({ gamePhase: 'SPACEPORT_WELCOME' }), 'Kepler b').bodyName
    ).toBeUndefined();
  });
});
