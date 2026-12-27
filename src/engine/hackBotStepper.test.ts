import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';
import {
  HACK_BOT_CAPACITY,
  HACK_BOT_CATCH_UP_CAP_SECONDS,
  HACK_BOT_DWELL_SECONDS,
  HACK_BOT_MAX_RUNS_PER_SESSION,
} from './hackBotConstants';
import { evaluateFinancialAlerts } from './financials';
import { advanceHackBots } from './hackBotStepper';
import type {
  HackBotCommand,
  HackBotTurnEvaluator,
  HackBotTurnInput,
  HackBotTurnResult,
} from './hackBotTurn.types';
import { getEdgeTravelMetrics } from './starMapDiscovery';

const HOME = 'sol-earth-port';
const AWAY = 'alpha-ring-port';
/** Flight seconds of the one test lane (4.3 ly). */
const LANE_SECONDS = getEdgeTravelMetrics(4.3).durationSeconds;

/** Buys once into an empty hold, then waits. */
const buyOnce: HackBotTurnEvaluator = (input) => ({
  command: input.cargoQty === 0 ? { kind: 'buy', symbol: 'ORE', qty: 5 } : null,
  memory: input.memory,
  fault: null,
});

function answer(command: HackBotCommand | null, extra: Partial<HackBotTurnResult> = {}) {
  return (input: HackBotTurnInput): HackBotTurnResult => ({
    command,
    memory: input.memory,
    fault: null,
    ...extra,
  });
}

/** What the default script does, without the VM: buy at home, sell at the away port, otherwise fly on. */
const trader: HackBotTurnEvaluator = (input) => {
  const held = input.cargoQty;
  const command: HackBotCommand =
    input.nodeId === AWAY && held > 0
      ? { kind: 'sell', symbol: 'ORE', qty: held }
      : input.nodeId === HOME && held === 0
        ? { kind: 'buy', symbol: 'ORE', qty: 5 }
        : { kind: 'depart', toNodeId: input.nodeId === HOME ? AWAY : HOME };
  return { command, memory: input.memory, fault: null };
};

const world = fleetWorld;

function botOf(state: GameState, id = 'bot-1'): HackBotRecord {
  const bot = (state.hackBots ?? []).find((candidate) => candidate.id === id);
  if (bot === undefined) throw new Error(`no bot ${id}`);
  return bot;
}

function hacked(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return seededTestBot({ hijacked: true, settlement: 'skim', ...overrides });
}

describe('advanceHackBots: when it does nothing', () => {
  const state = world([seededTestBot()]);

  it('leaves the state alone without a runner, a fleet, time or a live run', () => {
    expect(advanceHackBots(state, undefined, 60)).toBe(state);
    expect(advanceHackBots(world([]), trader, 60)).toEqual(world([]));
    expect(advanceHackBots(state, trader, 0)).toBe(state);
    expect(advanceHackBots(state, trader, Number.NaN)).toBe(state);
    const over = { ...state, gamePhase: 'END_GAME' as const };
    expect(advanceHackBots(over, trader, 60)).toBe(over);
  });

  it('does not run a script before its turn is due', () => {
    const waiting = world([seededTestBot({ nextTurnAtSeconds: 100 })]);
    expect(advanceHackBots(waiting, trader, 99)).toEqual(waiting);
  });
});

describe('advanceHackBots: one trip', () => {
  const start = deepFreeze(world([seededTestBot({ nextTurnAtSeconds: 30 })]));

  it('buys, runs again at once, and departs for the lane at the same instant', () => {
    const next = advanceHackBots(start, trader, 30);
    const bot = botOf(next);
    expect(bot.cargo).toEqual({ symbol: 'ORE', qty: 5, costCredits: 50 });
    expect(bot.leg).toEqual({ toNodeId: AWAY, arriveAtSeconds: 30 + LANE_SECONDS });
    expect(bot.turnsRun).toBe(2);
  });

  it('docks after the flight time and waits one dwell before it runs again', () => {
    const next = advanceHackBots(start, trader, 30 + LANE_SECONDS);
    const bot = botOf(next);
    expect(bot.leg).toBeNull();
    expect(bot.nodeId).toBe(AWAY);
    expect(bot.nextTurnAtSeconds).toBe(30 + LANE_SECONDS + HACK_BOT_DWELL_SECONDS);
  });

  it('sells at the away port a dwell after docking, then flies home', () => {
    const next = advanceHackBots(start, trader, 30 + LANE_SECONDS + HACK_BOT_DWELL_SECONDS);
    const bot = botOf(next);
    expect(bot.cargo).toBeNull();
    expect(bot.leg?.toNodeId).toBe(HOME);
  });

  it('gives the same state however the span is cut', () => {
    const whole = advanceHackBots(start, trader, 3000);
    const cut = [700, 1, 1299, 1000].reduce<GameState>((state, seconds) => {
      const moved = advanceHackBots(state, trader, seconds);
      return { ...moved, elapsedSeconds: state.elapsedSeconds + seconds };
    }, start);
    expect(botOf(cut)).toEqual(botOf(whole));
  });
});

describe('advanceHackBots: a session of runs', () => {
  it('ends after the run cap and waits a dwell', () => {
    const buyOne = answer({ kind: 'buy', symbol: 'ORE', qty: 1 });
    const next = advanceHackBots(world([seededTestBot()]), buyOne, 1);
    const bot = botOf(next);
    expect(bot.turnsRun).toBe(HACK_BOT_MAX_RUNS_PER_SESSION);
    expect(bot.cargo?.qty).toBe(HACK_BOT_MAX_RUNS_PER_SESSION);
    expect(bot.nextTurnAtSeconds).toBe(HACK_BOT_DWELL_SECONDS);
  });

  it('waits a dwell when the script returns nothing', () => {
    const bot = botOf(advanceHackBots(world([seededTestBot()]), answer(null), 1));
    expect(bot).toMatchObject({ turnsRun: 1, nextTurnAtSeconds: HACK_BOT_DWELL_SECONDS });
  });

  it('keeps the memory a run returns, and the turn count scopes the next random stream', () => {
    const remember: HackBotTurnEvaluator = (input) => ({
      command: null,
      memory: { runs: input.turnIndex + 1 },
      fault: null,
    });
    const bot = botOf(advanceHackBots(world([seededTestBot()]), remember, 130));
    expect(bot.memory).toEqual({ runs: 2 });
    expect(bot.turnsRun).toBe(2);
  });

  it('hands each run only its own port, lanes and hold', () => {
    const seen: HackBotTurnInput[] = [];
    const spy: HackBotTurnEvaluator = (input) => {
      seen.push(input);
      return { command: null, memory: input.memory, fault: null };
    };
    advanceHackBots(world([seededTestBot()]), spy, 1);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      nodeId: HOME,
      capacity: HACK_BOT_CAPACITY,
      cargoSymbol: null,
      rngScope: 'fleet-world:bot-1:turn:0',
      quotes: [{ symbol: 'ORE', bid: 9, ask: 10 }],
      lanes: [{ toNodeId: AWAY, travelSeconds: LANE_SECONDS }],
    });
  });
});

describe('advanceHackBots: faults', () => {
  const bots = [seededTestBot({ id: 'bot-1' }), seededTestBot({ id: 'bot-2', seqId: 2 })];

  it('isolates a script fault to its own bot and stops its runs', () => {
    const fault = {
      kind: 'NameError',
      message: 'x is not defined',
      line: 4,
      col: 1,
      stack: [],
      memoryKeys: [],
    };
    const evaluator: HackBotTurnEvaluator = (input) =>
      input.botId === 'bot-1' ? { command: null, memory: input.memory, fault } : trader(input);
    const next = advanceHackBots(world(bots), evaluator, 5000);
    expect(botOf(next, 'bot-1')).toMatchObject({
      status: 'FAULT',
      lastFaultDump: { line: 4, trace: 'NameError: x is not defined', capturedAtMs: 0 },
    });
    expect(botOf(next, 'bot-1').turnsRun).toBe(1);
    expect(botOf(next, 'bot-2').status).toBe('ACTIVE');
    expect(botOf(next, 'bot-2').turnsRun).toBeGreaterThan(1);
  });

  interface Refusal {
    readonly name: string;
    readonly command: HackBotCommand;
    readonly message: RegExp;
    readonly bot?: Partial<HackBotRecord>;
  }

  const refused: readonly Refusal[] = [
    {
      name: 'an unknown commodity',
      command: { kind: 'buy', symbol: 'GOLD', qty: 1 },
      message: /does not trade GOLD/,
    },
    {
      name: 'a full hold',
      command: { kind: 'buy', symbol: 'ORE', qty: HACK_BOT_CAPACITY + 1 },
      message: /room for 40/,
    },
    {
      name: 'a second commodity',
      command: { kind: 'buy', symbol: 'ORE', qty: 1 },
      message: /one commodity at a time/,
      bot: { cargo: { symbol: 'GOLD', qty: 1, costCredits: 1 } },
    },
    {
      name: 'selling what it does not hold',
      command: { kind: 'sell', symbol: 'ORE', qty: 1 },
      message: /cannot sell 1/,
    },
    {
      name: 'a lane that does not exist',
      command: { kind: 'depart', toNodeId: 'nowhere' },
      message: /no lane from .* to nowhere/i,
    },
  ];

  it.each(refused)(
    'faults on $name, with no line because no script line caused it',
    ({ command, message, bot: overrides }) => {
      const next = advanceHackBots(world([seededTestBot(overrides)]), answer(command), 1);
      const bot = botOf(next);
      expect(bot.status).toBe('FAULT');
      expect(bot.lastFaultDump?.line).toBe(0);
      expect(bot.lastFaultDump?.trace).toMatch(message);
      expect(bot.nodeId).toBe(HOME);
    }
  );

  it('faults a player-settled buy the player cannot afford, and charges nothing', () => {
    const state = world([hacked({ settlement: 'player' })], { credits: 49 });
    const next = advanceHackBots(state, answer({ kind: 'buy', symbol: 'ORE', qty: 5 }), 1);
    expect(botOf(next).status).toBe('FAULT');
    expect(botOf(next).lastFaultDump?.trace).toMatch(/insufficient credits/i);
    expect(next.credits).toBe(49);
    expect(next.financialLedger).toEqual([]);
  });

  it('turns a runner that throws into a fault instead of an exception', () => {
    const broken: HackBotTurnEvaluator = () => {
      throw new Error('vm exploded');
    };
    const bot = botOf(advanceHackBots(world([seededTestBot()]), broken, 1));
    expect(bot.status).toBe('FAULT');
    expect(bot.lastFaultDump?.trace).toBe('RunnerError: vm exploded');
  });
});

describe('advanceHackBots: settlement', () => {
  const buyThenSell = (state: GameState, sellAt = 15): GameState => {
    const stocked = {
      ...botOf(state),
      cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
      nodeId: AWAY,
    };
    const priced = {
      ...state,
      hackBots: [stocked],
      portMarkets: { ...state.portMarkets, [AWAY]: { ORE: { bid: sellAt, ask: sellAt + 1 } } },
    };
    return advanceHackBots(priced, answer({ kind: 'sell', symbol: 'ORE', qty: 5 }), 1);
  };

  it('dummy: the player never sees a credit', () => {
    const start = world([seededTestBot()]);
    const next = buyThenSell(start);
    expect(next.credits).toBe(start.credits);
    expect(next.financialLedger).toEqual([]);
    expect(botOf(next).earnedCredits).toBeUndefined();
  });

  it('skim: the dummy pays the purchase and the player receives the profit', () => {
    const start = world([hacked()]);
    const bought = advanceHackBots(start, answer({ kind: 'buy', symbol: 'ORE', qty: 5 }), 1);
    expect(bought.credits).toBe(start.credits);
    const sold = buyThenSell(world([hacked()]));
    expect(sold.credits).toBe(start.credits + (75 - 50));
    expect(sold.financialLedger.map((entry) => [entry.kind, entry.deltaCredits])).toEqual([
      ['HACK_BOT_PAYOUT', 25],
    ]);
    expect(botOf(sold).earnedCredits).toBe(25);
  });

  it('skim: a sale below cost pays nothing and never charges the player', () => {
    const sold = buyThenSell(world([hacked()]), 5);
    expect(sold.credits).toBe(10_000);
    expect(sold.financialLedger).toEqual([]);
  });

  it('player: the player pays the purchase and receives the whole sale, one line each, named by bot', () => {
    const start = world([hacked({ settlement: 'player', name: 'Freighter Bot 7' })]);
    const bought = advanceHackBots(start, buyOnce, 1);
    expect(bought.credits).toBe(start.credits - 50);
    expect(bought.financialLedger).toHaveLength(1);
    expect(bought.financialLedger[0]).toMatchObject({
      kind: 'HACK_BOT_PURCHASE',
      deltaCredits: -50,
      systemId: HOME,
    });
    expect(bought.financialLedger[0]?.description).toContain('Freighter Bot 7');
    const sold = buyThenSell(world([hacked({ settlement: 'player' })]));
    expect(sold.financialLedger[0]).toMatchObject({ kind: 'HACK_BOT_PAYOUT', deltaCredits: 75 });
    expect(sold.totalCreditsEarned).toBe(75);
  });

  it('an unhacked bot trades into its own account whatever its setting says', () => {
    const start = world([seededTestBot({ settlement: 'player' })]);
    const next = advanceHackBots(start, answer({ kind: 'buy', symbol: 'ORE', qty: 5 }), 1);
    expect(next.credits).toBe(start.credits);
    expect(next.financialLedger).toEqual([]);
  });

  it('re-arms the low-balance alert when a sale lifts the balance out of its band', () => {
    const low = evaluateFinancialAlerts(
      world([hacked({ settlement: 'player' })], { credits: 5, financialAlerts: [] })
    );
    expect(low.triggeredFinancialAlertIds).toEqual(['LOW_BALANCE']);
    const sold = buyThenSell(low);
    expect(sold.credits).toBe(80);
    expect(sold.triggeredFinancialAlertIds).toEqual([]);
    expect(sold.financialAlerts).toEqual(low.financialAlerts);
  });

  it('stamps ledger lines with the moment of the trade, not the end of the span', () => {
    const start = world([hacked({ settlement: 'player', nextTurnAtSeconds: 42 })]);
    const next = advanceHackBots(start, buyOnce, 500);
    expect(next.financialLedger.map((entry) => entry.timestampElapsedSeconds)).toEqual([42]);
    expect(next.elapsedSeconds).toBe(start.elapsedSeconds);
  });
});

describe('advanceHackBots: order and state', () => {
  it('takes turns in seqId order when several bots are due at the same instant', () => {
    const order: string[] = [];
    const record: HackBotTurnEvaluator = (input) => {
      order.push(input.botId);
      return { command: null, memory: input.memory, fault: null };
    };
    const bots = [
      seededTestBot({ id: 'c', seqId: 3 }),
      seededTestBot({ id: 'a', seqId: 1 }),
      seededTestBot({ id: 'b', seqId: 2 }),
    ];
    advanceHackBots(world(bots), record, 1);
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('lets a paused bot finish its flight but not run, and a faulted bot does nothing', () => {
    const leg = { toNodeId: AWAY, arriveAtSeconds: 100 };
    const bots = [
      seededTestBot({ id: 'paused', status: 'IDLE', leg, seqId: 1 }),
      seededTestBot({ id: 'faulted', status: 'FAULT', seqId: 2 }),
    ];
    const next = advanceHackBots(world(bots), trader, 10_000);
    expect(botOf(next, 'paused')).toMatchObject({ nodeId: AWAY, leg: null, turnsRun: 0 });
    expect(botOf(next, 'faulted').turnsRun).toBe(0);
  });

  it('runs a bot whose turn is already overdue at the start of the span, never in the past', () => {
    const state = world([seededTestBot({ nextTurnAtSeconds: -500 })], { elapsedSeconds: 1000 });
    const bot = botOf(advanceHackBots(state, answer(null), 10));
    expect(bot.nextTurnAtSeconds).toBe(1000 + HACK_BOT_DWELL_SECONDS);
  });

  it('never mutates the state it is given', () => {
    const frozen = deepFreeze(world([hacked({ settlement: 'player' })]));
    expect(() => advanceHackBots(frozen, trader, 5000)).not.toThrow();
  });
});

describe('advanceHackBots: the catch-up cap', () => {
  const day = HACK_BOT_CATCH_UP_CAP_SECONDS;

  it('simulates every turn of a span up to 24 hours', () => {
    const calls: number[] = [];
    const count: HackBotTurnEvaluator = (input) => {
      calls.push(input.turnIndex);
      return { command: null, memory: input.memory, fault: null };
    };
    advanceHackBots(world([seededTestBot()]), count, day);
    expect(calls).toHaveLength(day / HACK_BOT_DWELL_SECONDS + 1);
  });

  it('skips time beyond 24 hours: bots go home with their cargo and only the last day runs', () => {
    const away = seededTestBot({
      nodeId: AWAY,
      cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
      nextTurnAtSeconds: 5,
    });
    const faulted = seededTestBot({ id: 'bot-2', seqId: 2, status: 'FAULT', nodeId: AWAY });
    const times: number[] = [];
    const wait: HackBotTurnEvaluator = (input) => {
      times.push(input.turnIndex);
      return { command: null, memory: input.memory, fault: null };
    };
    const span = 3 * day;
    const next = advanceHackBots(world([away, faulted]), wait, span);
    expect(botOf(next).nodeId).toBe(HOME);
    expect(botOf(next).cargo?.qty).toBe(5);
    expect(botOf(next, 'bot-2')).toMatchObject({ status: 'FAULT', nodeId: AWAY });
    expect(times).toHaveLength(day / HACK_BOT_DWELL_SECONDS + 1);
    expect(botOf(next).nextTurnAtSeconds).toBeGreaterThan(2 * day);
    expect(next.elapsedSeconds).toBe(0);
  });
});
