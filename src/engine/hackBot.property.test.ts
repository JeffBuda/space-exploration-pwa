import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import type { GameState } from './gameStateMachine.types';
import { HACK_BOT_CAPACITY, HACK_BOT_CATCH_UP_CAP_SECONDS } from './hackBotConstants';
import { loopOfPath } from './hackBotSeeding';
import { advanceHackBots } from './hackBotStepper';
import type { HackBotRecord, HackBotSettlement } from './hackBot.types';
import type { HackBotCommand, HackBotTurnEvaluator } from './hackBotTurn.types';

const HOME = 'sol-earth-port';
const AWAY = 'alpha-ring-port';

const ids = fc.stringMatching(/^[a-z][a-z0-9-]{0,11}$/);
const paths = fc.uniqueArray(ids, { minLength: 2, maxLength: 5 });

const commands: fc.Arbitrary<HackBotCommand | null> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc
      .integer({ min: 1, max: HACK_BOT_CAPACITY })
      .map((qty) => ({ kind: 'buy' as const, symbol: 'ORE', qty })),
  },
  {
    weight: 3,
    arbitrary: fc
      .integer({ min: 1, max: HACK_BOT_CAPACITY })
      .map((qty) => ({ kind: 'sell' as const, symbol: 'ORE', qty })),
  },
  {
    weight: 4,
    arbitrary: fc
      .constantFrom(HOME, AWAY, 'nowhere')
      .map((toNodeId) => ({ kind: 'depart' as const, toNodeId })),
  },
  { weight: 1, arbitrary: fc.constant(null) }
);

const settlements: fc.Arbitrary<HackBotSettlement> = fc.constantFrom('dummy', 'skim', 'player');

interface Fleet {
  readonly state: GameState;
  readonly script: readonly (HackBotCommand | null)[];
  readonly seconds: number;
}

/** A small fleet that follows a random command list, one entry per run of each bot. */
const fleets: fc.Arbitrary<Fleet> = fc
  .record({
    settlementsOf: fc.array(settlements, { minLength: 1, maxLength: 4 }),
    hackedOf: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
    script: fc.array(commands, { minLength: 1, maxLength: 24 }),
    seconds: fc.integer({ min: 0, max: 120_000 }),
    credits: fc.integer({ min: 0, max: 5_000 }),
  })
  .map(({ settlementsOf, hackedOf, script, seconds, credits }) => ({
    state: fleetWorld(
      settlementsOf.map((settlement, index): HackBotRecord =>
        seededTestBot({
          id: `bot-${String(index + 1)}`,
          seqId: index + 1,
          settlement,
          hijacked: hackedOf[index] ?? false,
          nextTurnAtSeconds: index * 37,
        })
      ),
      { credits }
    ),
    script,
    seconds,
  }));

function scripted(script: readonly (HackBotCommand | null)[]): HackBotTurnEvaluator {
  return (input) => ({
    command: script[input.turnIndex % script.length] ?? null,
    memory: input.memory,
    fault: null,
  });
}

/** The fields a fleet advance may change; everything else of the game must stay as it was. */
const FLEET_OWNED = new Set([
  'hackBots',
  'credits',
  'financialLedger',
  'totalCreditsEarned',
  'financialAlerts',
  'triggeredFinancialAlertIds',
]);

function changedKeys(before: GameState, after: GameState): string[] {
  return Object.keys(after).filter(
    (key) => JSON.stringify(Reflect.get(after, key)) !== JSON.stringify(Reflect.get(before, key))
  );
}

describe('freighter fleet properties', () => {
  it('keeps the credits equal to the books: start plus every ledger line, never below zero', () => {
    fc.assert(
      fc.property(fleets, ({ state, script, seconds }) => {
        const after = advanceHackBots(state, scripted(script), seconds);
        const booked = after.financialLedger.reduce((sum, entry) => sum + entry.deltaCredits, 0);
        expect(after.credits).toBe(state.credits + booked);
        expect(after.credits).toBeGreaterThanOrEqual(0);
        const last = after.financialLedger.at(-1);
        if (last !== undefined) expect(last.balanceAfter).toBe(after.credits);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('changes nothing about the map, the ship or discovery, only the fleet and the books', () => {
    fc.assert(
      fc.property(fleets, ({ state, script, seconds }) => {
        const after = advanceHackBots(state, scripted(script), seconds);
        const foreign = changedKeys(state, after).filter((key) => !FLEET_OWNED.has(key));
        expect(foreign).toEqual([]);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('is deterministic: the same fleet and the same seconds give the same state', () => {
    fc.assert(
      fc.property(fleets, ({ state, script, seconds }) => {
        const first = advanceHackBots(state, scripted(script), seconds);
        const second = advanceHackBots(state, scripted(script), seconds);
        expect(second).toEqual(first);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('gives the same fleet however a span within the catch-up cap is cut into ticks', () => {
    fc.assert(
      fc.property(
        fleets,
        fc.integer({ min: 30, max: 3_000 }),
        ({ state, script, seconds: drawn }, tick) => {
          const seconds = Math.min(drawn, HACK_BOT_CATCH_UP_CAP_SECONDS);
          const evaluate = scripted(script);
          const whole = advanceHackBots(state, evaluate, seconds);
          const stepped = Array.from({ length: Math.ceil(seconds / tick) }).reduce<GameState>(
            (current, _, index) => {
              const chunk = Math.min(tick, seconds - index * tick);
              const moved = advanceHackBots(current, evaluate, chunk);
              return { ...moved, elapsedSeconds: current.elapsedSeconds + chunk };
            },
            state
          );
          expect(stepped.hackBots).toEqual(whole.hackBots);
          expect(stepped.financialLedger.map((entry) => entry.deltaCredits)).toEqual(
            whole.financialLedger.map((entry) => entry.deltaCredits)
          );
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('has no route clock: without a runner, or a command to leave, no freighter ever moves', () => {
    fc.assert(
      fc.property(fleets, ({ state, seconds }) => {
        expect(advanceHackBots(state, undefined, seconds)).toBe(state);
        const idle = advanceHackBots(state, scripted([null]), seconds);
        (idle.hackBots ?? []).forEach((bot) => {
          expect(bot.nodeId).toBe(HOME);
          expect(bot.leg).toBeNull();
          expect('phaseSeconds' in bot).toBe(false);
        });
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('never leaves a bot in the air and docked at once, or holding more than the hold takes', () => {
    fc.assert(
      fc.property(fleets, ({ state, script, seconds }) => {
        const after = advanceHackBots(state, scripted(script), seconds);
        (after.hackBots ?? []).forEach((bot) => {
          expect([HOME, AWAY]).toContain(bot.nodeId);
          expect(bot.cargo?.qty ?? 0).toBeLessThanOrEqual(HACK_BOT_CAPACITY);
          expect(bot.cargo === null || bot.cargo.qty > 0).toBe(true);
          expect(bot.nextTurnAtSeconds).toBeGreaterThanOrEqual(0);
        });
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});

describe('loop properties', () => {
  it('starts and ends the lane path unchanged and never repeats its far end', () => {
    fc.assert(
      fc.property(paths, (path) => {
        const loop = loopOfPath(path);
        expect(loop.slice(0, path.length)).toEqual(path);
        expect(loop.filter((node) => node === path[path.length - 1])).toHaveLength(1);
        expect(loop).toHaveLength(Math.max(1, 2 * path.length - 2));
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
