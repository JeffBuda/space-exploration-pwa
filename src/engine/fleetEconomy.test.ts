import { describe, expect, it } from 'vitest';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import { SECONDS_PER_HOUR } from './constants';
import { advanceFleetAndEconomy } from './fleetEconomy';
import type { GameState } from './gameStateMachine.types';
import { HACK_BOT_CATCH_UP_CAP_SECONDS } from './hackBotConstants';
import type { HackBotCommand, HackBotTurnEvaluator } from './hackBotTurn.types';
import { advanceHourlyEconomy } from './hourlyEconomy';

const HOME = 'sol-earth-port';
const AWAY = 'alpha-ring-port';

/** Buys one unit at home and sells it at the away port, so the ledger fills with both kinds of line. */
const tradeBothWays: HackBotTurnEvaluator = (input) => {
  const command: HackBotCommand =
    input.nodeId === AWAY && input.cargoQty > 0
      ? { kind: 'sell', symbol: 'ORE', qty: input.cargoQty }
      : input.nodeId === HOME && input.cargoQty === 0
        ? { kind: 'buy', symbol: 'ORE', qty: 3 }
        : { kind: 'depart', toNodeId: input.nodeId === HOME ? AWAY : HOME };
  return { command, memory: input.memory, fault: null };
};

function playerSettled(): GameState {
  return fleetWorld([
    seededTestBot({ hijacked: true, settlement: 'player', nextTurnAtSeconds: 0 }),
  ]);
}

/** What a caller does: advance the fleet and economy, then move the clock on. */
function advance(state: GameState, seconds: number): GameState {
  const { state: next } = advanceFleetAndEconomy(state, tradeBothWays, seconds);
  return { ...next, elapsedSeconds: state.elapsedSeconds + seconds };
}

describe('advanceFleetAndEconomy', () => {
  it('is the plain hourly economy when there is no fleet or no runner', () => {
    const empty = fleetWorld([]);
    const plain = advanceHourlyEconomy(empty, 5400);
    expect(advanceFleetAndEconomy(empty, tradeBothWays, 5400)).toEqual(plain);
    const world = playerSettled();
    expect(advanceFleetAndEconomy(world, undefined, 5400)).toEqual(
      advanceHourlyEconomy(world, 5400)
    );
  });

  it('ignores a span that is not a positive finite number of seconds', () => {
    const world = playerSettled();
    expect(advanceFleetAndEconomy(world, tradeBothWays, 0).state).toEqual(world);
    expect(advanceFleetAndEconomy(world, tradeBothWays, Number.NaN).state).toEqual(world);
  });

  it('leaves the clock to the caller', () => {
    const world = { ...playerSettled(), elapsedSeconds: 500 };
    expect(advanceFleetAndEconomy(world, tradeBothWays, 7200).state.elapsedSeconds).toBe(500);
  });

  it('writes bot lines and maintenance bills as one running balance, in time order', () => {
    const after = advance(playerSettled(), 5 * SECONDS_PER_HOUR);
    const kinds = new Set(after.financialLedger.map((entry) => entry.kind));
    expect(kinds).toContain('MAINTENANCE_BILL');
    expect(kinds).toContain('HACK_BOT_PURCHASE');
    const times = after.financialLedger.map((entry) => entry.timestampElapsedSeconds);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    after.financialLedger.reduce((balance, entry) => {
      expect(entry.balanceAfter).toBe(balance + entry.deltaCredits);
      return entry.balanceAfter;
    }, playerSettled().credits);
  });

  it('gives the same state whether the span is one call or many', () => {
    const whole = advance(playerSettled(), 6 * SECONDS_PER_HOUR);
    const stepped = Array.from({ length: 6 * 60 }).reduce<GameState>(
      (state) => advance(state, 60),
      playerSettled()
    );
    expect(stepped.hackBots).toEqual(whole.hackBots);
    expect(stepped.financialLedger).toEqual(whole.financialLedger);
    expect(stepped.credits).toBe(whole.credits);
  });

  it('settles every hour of a long absence but runs the fleet for only the last day', () => {
    const days = 3;
    const world = fleetWorld([
      seededTestBot({
        nodeId: AWAY,
        hijacked: true,
        armedScriptSource: undefined,
        nextTurnAtSeconds: 0,
      }),
    ]);
    const hours = (days * 86_400) / SECONDS_PER_HOUR;
    const { state, summary } = advanceFleetAndEconomy(world, tradeBothWays, days * 86_400);
    expect(summary.hoursSettled).toBe(hours);
    expect(state.hackBots?.[0]?.turnsRun).toBeLessThanOrEqual(
      HACK_BOT_CATCH_UP_CAP_SECONDS / 60 + 1
    );
  });
});
