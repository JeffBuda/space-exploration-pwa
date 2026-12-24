import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import { createSeededHackBot } from './hackBotTemplates';
import {
  HACK_BOT_DWELL_SECONDS,
  freighterNodeAt,
  locateHackBots,
  routePeriodSeconds,
} from './hackBotRoute';
import type { RouteEdge } from './mapTypes';
import { getEdgeTravelMetrics } from './starMapDiscovery';

const LANE_DISTANCE_LY = 4;
const LANE_SECONDS = getEdgeTravelMetrics(LANE_DISTANCE_LY).durationSeconds;

const EDGES: readonly RouteEdge[] = [
  { id: 'a-b', sourceId: 'a', targetId: 'b', distanceLY: LANE_DISTANCE_LY, hasPirates: false },
  { id: 'b-c', sourceId: 'b', targetId: 'c', distanceLY: LANE_DISTANCE_LY, hasPirates: false },
];

const ROUTE = ['a', 'b', 'c', 'b'] as const;

describe('routePeriodSeconds', () => {
  it('adds every dwell and every lane around the loop', () => {
    expect(routePeriodSeconds(ROUTE, EDGES)).toBe(4 * HACK_BOT_DWELL_SECONDS + 4 * LANE_SECONDS);
  });

  it('counts a missing lane as no travel time', () => {
    expect(routePeriodSeconds(['a', 'z'], EDGES)).toBe(2 * HACK_BOT_DWELL_SECONDS);
  });
});

describe('freighterNodeAt', () => {
  const bot = { route: ROUTE, phaseSeconds: 0 };

  it('starts docked at the first node of its loop', () => {
    expect(freighterNodeAt(bot, EDGES, 0)).toBe('a');
  });

  it('stays docked for the dwell, then is on the lane', () => {
    expect(freighterNodeAt(bot, EDGES, HACK_BOT_DWELL_SECONDS - 1)).toBe('a');
    expect(freighterNodeAt(bot, EDGES, HACK_BOT_DWELL_SECONDS + 1)).toBeNull();
  });

  it('docks at the next node once the lane is flown', () => {
    const arrivedAtB = HACK_BOT_DWELL_SECONDS + LANE_SECONDS;
    expect(freighterNodeAt(bot, EDGES, arrivedAtB)).toBe('b');
    expect(freighterNodeAt(bot, EDGES, arrivedAtB + HACK_BOT_DWELL_SECONDS - 1)).toBe('b');
  });

  it('repeats its loop forever', () => {
    const period = routePeriodSeconds(ROUTE, EDGES);
    expect(freighterNodeAt(bot, EDGES, period)).toBe('a');
    expect(freighterNodeAt(bot, EDGES, 3 * period + 1)).toBe('a');
  });

  it('starts part way round the loop when phased', () => {
    const phased = { route: ROUTE, phaseSeconds: HACK_BOT_DWELL_SECONDS + LANE_SECONDS };
    expect(freighterNodeAt(phased, EDGES, 0)).toBe('b');
  });

  it('wraps a negative elapsed time back onto the loop', () => {
    const period = routePeriodSeconds(ROUTE, EDGES);
    expect(freighterNodeAt(bot, EDGES, -period)).toBe('a');
  });
});

describe('locateHackBots', () => {
  function stateWith(hackBots: GameState['hackBots'], elapsedSeconds: number): GameState {
    return {
      ...createInitialGameState('route-seed'),
      universeEdges: EDGES,
      hackBots,
      elapsedSeconds,
    };
  }

  it('locates each freighter from the run clock', () => {
    const bot = createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot 1',
      archetype: 'arbitrage',
      route: ROUTE,
      phaseSeconds: 0,
      homePortId: 'a',
      awayPortId: 'c',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    });
    expect(locateHackBots(stateWith([bot], 0)).map((located) => located.locationNodeId)).toEqual([
      'a',
    ]);
    expect(
      locateHackBots(stateWith([bot], HACK_BOT_DWELL_SECONDS + 1)).map(
        (located) => located.locationNodeId
      )
    ).toEqual([null]);
  });

  it('is empty for a save with no freighters', () => {
    const { hackBots: _omitted, ...rest } = createInitialGameState('route-seed');
    expect(locateHackBots(rest)).toEqual([]);
  });
});
