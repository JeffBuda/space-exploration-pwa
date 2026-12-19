import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { ledgerIntents } from '@/playkit/ledgerView';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { tickFor, uiFirstLeg, uiWarpAction } from '@/test/warpAction';
import { MAX_TICK_SECONDS } from './constants';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import { getDirectNeighborIds } from './starMapDiscovery';
import { PROPERTY_RUNS } from '@/test/propertyBudget';

const SEEDS = ['hardening-a', 'hardening-b', 'sol-prime-001', 'test-seed'] as const;
const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261216);
const fcOptions = { numRuns: PROPERTY_RUNS, seed: FUZZ_SEED } as const;

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`test setup: missing ${what}`);
  return value;
}

function hubState(seed: string, overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(seed), gamePhase: 'STAR_SYSTEM_HUB', ...overrides };
}

function plotted(seed: string, nodeId: string): GameState {
  return gameReducer(hubState(seed), { type: 'PLOT_ROUTE_NODE', payload: { nodeId } });
}

function solRoutes(): readonly GameState[] {
  return SEEDS.flatMap((seed) => {
    const base = hubState(seed);
    return getDirectNeighborIds('sol', base.universeEdges)
      .filter((id) => base.revealedNodeIds.includes(id))
      .map((id) => plotted(seed, id))
      .filter((state) => state.activeRoute.length > 0);
  });
}

const warpIntent = must(
  ledgerIntents().find((entry) => entry.key === 'ENGAGE_WARP'),
  'the ENGAGE_WARP intent'
).intent;

const warp = (cost: unknown, seconds: unknown): GameAction =>
  ({
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: cost, firstLegSeconds: seconds },
  }) as GameAction;

describe('ENGAGE_WARP: the engine prices the first leg itself (S0a-1)', () => {
  const routes = solRoutes();

  it('has routes to check on every seed', () => {
    expect(routes.length).toBeGreaterThanOrEqual(SEEDS.length);
  });

  it.each(routes.map((state, index) => [index, state] as const))(
    'route %i: the Begin Transit payload and the StarBot/autopilot payload both launch the same hop',
    (_index, state) => {
      const viaUi = gameReducer(state, uiWarpAction(state));
      const [viaPlaykit] = warpIntent.plan(observe(state, REGISTRY), {});
      expect(viaUi.gamePhase).toBe('IN_TRANSIT');
      expect(viaPlaykit).toEqual(uiWarpAction(state));
      expect(gameReducer(state, must(viaPlaykit, 'playkit warp'))).toEqual(viaUi);
    }
  );

  it.each(routes.map((state, index) => [index, state] as const))(
    'route %i: a hostile first-leg price leaves the state untouched',
    (_index, state) => {
      const leg = must(uiFirstLeg(state), 'first leg');
      const hostile: readonly [unknown, unknown][] = [
        [0, 0],
        [0.0001, 0.0001],
        [leg.energyCost, 0.0001],
        [0.0001, leg.durationSeconds],
        [Number.NaN, Number.NaN],
        [Number.POSITIVE_INFINITY, leg.durationSeconds],
        [-leg.energyCost, leg.durationSeconds],
        [leg.energyCost, -leg.durationSeconds],
        [state.currentEnergy + 1, leg.durationSeconds],
        [String(leg.energyCost), leg.durationSeconds],
        [leg.energyCost, String(leg.durationSeconds)],
        [undefined, undefined],
        [null, null],
        [leg.energyCost - 1, leg.durationSeconds],
        [leg.energyCost, leg.durationSeconds - 1],
      ];
      for (const [cost, seconds] of hostile) {
        expect(gameReducer(state, warp(cost, seconds))).toBe(state);
      }
    }
  );

  it('property: any payload either changes nothing or launches exactly the lane price', () => {
    const state = must(routes[0], 'a plotted route');
    const leg = must(uiFirstLeg(state), 'first leg');
    const number = fc.oneof(
      fc.double({ noNaN: false }),
      fc.integer({ min: -5, max: 500 }),
      fc.constantFrom(leg.energyCost, leg.durationSeconds)
    );
    fc.assert(
      fc.property(number, number, (cost, seconds) => {
        const next = gameReducer(state, warp(cost, seconds));
        if (next === state) return true;
        return (
          next.activeHop?.energyCost === leg.energyCost &&
          next.activeHop.totalSeconds === leg.durationSeconds &&
          next.currentEnergy === state.currentEnergy - leg.energyCost
        );
      }),
      fcOptions
    );
  });

  it('a warp from a hub with no plotted lane is refused', () => {
    const state = hubState('hardening-a');
    expect(gameReducer(state, warp(5, 60))).toBe(state);
  });
});

describe('ENTER_SPACEPORT: the universe decides whether there is a port (S0a-1)', () => {
  const base = hubState('hardening-a');
  const ids = Object.keys(base.universeNodes);

  it('has both port and no-port systems to check', () => {
    expect(ids.some((id) => base.universeNodes[id]?.hasSpaceport)).toBe(true);
    expect(ids.some((id) => !base.universeNodes[id]?.hasSpaceport)).toBe(true);
  });

  it('docks exactly where the universe has a port, whichever way the payload leans', () => {
    for (const id of ids.slice(0, 80)) {
      const state = hubState('hardening-a', { currentLocationId: id });
      const port = state.universeNodes[id]?.hasSpaceport ?? false;
      for (const claim of [true, false]) {
        const next = gameReducer(state, {
          type: 'ENTER_SPACEPORT',
          payload: { hasSpaceport: claim },
        });
        const docked = next.gamePhase === 'SPACEPORT_WELCOME';
        expect(docked).toBe(port && claim);
        if (!docked) expect(next).toBe(state);
      }
    }
  });

  it('refuses a payload that is not a boolean', () => {
    const state = hubState('hardening-a');
    for (const claim of [1, 'true', null, undefined, {}]) {
      const action = { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: claim } } as GameAction;
      expect(gameReducer(state, action)).toBe(state);
    }
  });
});

describe('TICK: a delta is finite and bounded (S0a-1)', () => {
  const state = hubState('hardening-a', { currentEnergy: 10 });
  const tickOf = (deltaSeconds: unknown): GameAction =>
    ({ type: 'TICK', payload: { deltaMs: 0, deltaSeconds } }) as GameAction;

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1, '60', null])(
    'refuses a delta of %s and returns the same state',
    (delta) => {
      expect(gameReducer(state, tickOf(delta))).toBe(state);
    }
  );

  it('a delta below the bound is applied in full', () => {
    expect(gameReducer(state, tickFor(3600)).elapsedSeconds).toBe(state.elapsedSeconds + 3600);
  });

  it('a delta of exactly the bound is applied in full', () => {
    expect(gameReducer(state, tickFor(MAX_TICK_SECONDS)).elapsedSeconds).toBe(
      state.elapsedSeconds + MAX_TICK_SECONDS
    );
  });

  it.each([MAX_TICK_SECONDS + 1, 1e9, 1e12, Number.MAX_VALUE])(
    'a delta of %s advances the clock by the bound and no more',
    (delta) => {
      const next = gameReducer(state, tickFor(delta));
      expect(next.elapsedSeconds).toBe(state.elapsedSeconds + MAX_TICK_SECONDS);
      expect(next).toEqual(gameReducer(state, tickFor(MAX_TICK_SECONDS)));
    }
  );

  it('a longest legitimate wait (energy from empty to full) is far below the bound', () => {
    const emptyToFullSeconds = 100 * 60;
    expect(emptyToFullSeconds).toBeLessThan(MAX_TICK_SECONDS);
  });

  it('property: one tick never advances the clock past the bound, and never to a non-finite value', () => {
    fc.assert(
      fc.property(fc.double(), (delta) => {
        const next = gameReducer(state, tickFor(delta));
        const advanced = next.elapsedSeconds - state.elapsedSeconds;
        return (
          Number.isFinite(next.elapsedSeconds) && advanced >= 0 && advanced <= MAX_TICK_SECONDS
        );
      }),
      fcOptions
    );
  });
});

describe('TICK and TIME_SKIP_CLICK: arrival reads the port from the universe (S0a-1)', () => {
  const underway = (toPort: boolean): GameState => {
    const base = hubState('hardening-a');
    const target = must(
      Object.keys(base.universeNodes).find(
        (id) => id !== 'sol' && (base.universeNodes[id]?.hasSpaceport ?? false) === toPort
      ),
      'destination'
    );
    return {
      ...base,
      gamePhase: 'IN_TRANSIT',
      ambushTriggeredThisLeg: true,
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: target,
        remainingSeconds: 1,
        totalSeconds: 1,
        energyCost: 1,
      },
    };
  };

  it.each([
    [true, 'SPACEPORT_WELCOME'],
    [false, 'STAR_SYSTEM_HUB'],
  ] as const)(
    'a destination with port=%s arrives in %s whatever the payload claims',
    (port, phase) => {
      const state = underway(port);
      for (const claim of [true, false, undefined]) {
        const viaTick = gameReducer(state, {
          type: 'TICK',
          payload: { deltaMs: 1000, deltaSeconds: 1, destinationHasSpaceport: claim },
        });
        const viaSkip = gameReducer(state, {
          type: 'TIME_SKIP_CLICK',
          payload: { comboTier: 10, destinationHasSpaceport: claim },
        });
        expect(viaTick.gamePhase).toBe(phase);
        expect(viaSkip.gamePhase).toBe(phase);
      }
    }
  );
});
