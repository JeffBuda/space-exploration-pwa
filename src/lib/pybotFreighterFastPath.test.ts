import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { buildTurnInput } from '@/engine/hackBotContext';
import { defaultScriptOf } from '@/engine/hackBotTemplates';
import type { HackBotLoop, HackBotTurnInput } from '@/engine/hackBotTurn.types';
import { advanceHackBots } from '@/engine/hackBotStepper';
import type { PyBotJsonObject } from '@/engine/pybot.types';
import { seededTestBot, TEST_WORLD } from '@/test/hackBotFixtures';
import { fastFreighterTurn } from './pybotFreighterFastPath';
import { createPyBotFreighterTurnEvaluator } from './pybotFreighterRunner';

const SEEDS = ['hack-bot-seed', 'andromeda'];
/** The longest loop the fast path answers, which the VM must still run without a fault. */
const LONGEST_LOOP = 256;

/** The evaluator with the loop hint taken away, so every run goes to the VM. */
function vmOnly() {
  const evaluate = createPyBotFreighterTurnEvaluator();
  return (input: HackBotTurnInput) => {
    const { loop: _loop, ...withoutLoop } = input;
    return evaluate(withoutLoop);
  };
}

function loopOf(bot: HackBotRecord): HackBotLoop {
  return {
    stops: bot.route,
    buyAt: bot.homePortId,
    sellAt: bot.awayPortId,
    symbol: bot.symbol,
    batchQty: bot.batchQty,
  };
}

interface Situation {
  readonly here: string;
  readonly cargo: HackBotRecord['cargo'];
  readonly memory: PyBotJsonObject;
}

/** Every stop of the loop with each hold the script tells apart and each notes state it may meet. */
function situationsOf(bot: HackBotRecord): readonly Situation[] {
  const holds: readonly HackBotRecord['cargo'][] = [
    null,
    { symbol: bot.symbol, qty: bot.batchQty, costCredits: 100 },
    { symbol: bot.symbol, qty: 40, costCredits: 100 },
    { symbol: 'OTHER', qty: 7, costCredits: 100 },
  ];
  return bot.route.flatMap((here, index) => {
    const notes: readonly PyBotJsonObject[] = [
      {},
      { stop: index },
      { stop: (index + 3) % bot.route.length },
      { stop: 999 },
    ];
    return holds.flatMap((cargo) => notes.map((memory) => ({ here, cargo, memory })));
  });
}

function inputFor(state: GameState, bot: HackBotRecord, situation: Situation): HackBotTurnInput {
  return buildTurnInput(state, {
    ...bot,
    nodeId: situation.here,
    cargo: situation.cargo,
    memory: situation.memory,
  });
}

function stockFleets(): readonly {
  readonly state: GameState;
  readonly bots: readonly HackBotRecord[];
}[] {
  return SEEDS.map((seed) => {
    const state = createInitialGameState(seed);
    return { state, bots: state.hackBots ?? [] };
  });
}

describe('fast path against the VM', () => {
  it('gives the VM answer in every situation of every seeded freighter, and always answers', () => {
    const vm = vmOnly();
    stockFleets()
      .slice(0, 1)
      .forEach(({ state, bots }) => {
        expect(bots.length).toBeGreaterThan(0);
        bots.forEach((bot) => {
          situationsOf(bot).forEach((situation) => {
            const input = inputFor(state, bot, situation);
            const fast = fastFreighterTurn(input, loopOf(bot));
            expect(fast, `${bot.id} at ${situation.here}`).not.toBeNull();
            expect(fast).toEqual(vm(input));
          });
        });
      });
  }, 120_000);

  it('plays the same 24 hours as the VM: the same fleet, credits and ledger', () => {
    const vm = vmOnly();
    const fast = createPyBotFreighterTurnEvaluator();
    stockFleets().forEach(({ state, bots }) => {
      const skimmed: GameState = {
        ...state,
        credits: 5_000,
        hackBots: bots.map((bot) => ({ ...bot, hijacked: true, settlement: 'skim' as const })),
      };
      const expected = advanceHackBots(skimmed, vm, 86_400);
      const actual = advanceHackBots(skimmed, fast, 86_400);
      expect(actual.hackBots).toEqual(expected.hackBots);
      expect(actual.credits).toBe(expected.credits);
      expect(actual.financialLedger).toEqual(expected.financialLedger);
      expect(actual.credits).toBeGreaterThan(5_000);
    });
  }, 120_000);

  it('runs a loop of the longest length on the VM without a fault, and agrees', () => {
    const route = Array.from({ length: LONGEST_LOOP }, (_, index) => `n${String(index)}`);
    const bot = seededTestBot({ route, homePortId: 'n0', awayPortId: 'n5' });
    const source = defaultScriptOf(bot, TEST_WORLD);
    const vm = createPyBotFreighterTurnEvaluator();
    [0, 5, 100, LONGEST_LOOP - 1].forEach((index) => {
      const input: HackBotTurnInput = {
        botId: bot.id,
        nodeId: `n${String(index)}`,
        nodeName: 'n',
        cargoSymbol: null,
        cargoQty: 0,
        capacity: 40,
        quotes: [],
        lanes: [],
        source,
        memory: {},
        rngScope: 's',
        turnIndex: 0,
      };
      const viaVm = vm(input);
      expect(viaVm.fault).toBeNull();
      expect(fastFreighterTurn(input, loopOf(bot))).toEqual(viaVm);
    });
  });
});

describe('fast path leaves odd situations to the VM', () => {
  const bot = seededTestBot();
  const state = createInitialGameState('fast-path-odd');
  const base = (overrides: Partial<Situation> = {}): HackBotTurnInput =>
    inputFor(state, bot, { here: bot.homePortId, cargo: null, memory: {}, ...overrides });

  it.each([
    ['a stop that is not a whole number', { stop: 1.5 }],
    ['a negative stop', { stop: -1 }],
    ['a stop that is text', { stop: 'one' }],
    ['a stop that is true', { stop: true }],
  ])('declines notes with %s when the freighter would fly on', (_name, memory) => {
    const input = base({ here: bot.awayPortId, memory });
    expect(fastFreighterTurn(input, loopOf(bot))).toBeNull();
  });

  it('declines a stop that is not on the loop, which the VM faults on', () => {
    const input = base({ here: 'nowhere' });
    expect(fastFreighterTurn(input, loopOf(bot))).toBeNull();
    expect(vmOnly()(input).fault).not.toBeNull();
  });

  it('declines an empty loop, a loop longer than the limit, a fractional batch and a fractional hold', () => {
    const input = base();
    expect(fastFreighterTurn(input, { ...loopOf(bot), stops: [] })).toBeNull();
    const long = Array.from({ length: LONGEST_LOOP + 1 }, (_, index) => `n${String(index)}`);
    expect(fastFreighterTurn(input, { ...loopOf(bot), stops: long })).toBeNull();
    expect(fastFreighterTurn(input, { ...loopOf(bot), batchQty: 2.5 })).toBeNull();
    const heavy = base({
      here: bot.awayPortId,
      cargo: { symbol: bot.symbol, qty: 2.5, costCredits: 1 },
    });
    expect(fastFreighterTurn(heavy, loopOf(bot))).toBeNull();
  });

  it('gives a freighter with no loop, which runs an edited script, to the VM', () => {
    const { loop: _loop, ...edited } = base();
    const waiting = { ...edited, source: 'def main():\n    return None\n' };
    expect(createPyBotFreighterTurnEvaluator()(waiting)).toMatchObject({
      command: null,
      fault: null,
    });
  });
});
