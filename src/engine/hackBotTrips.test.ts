/**
 * Several freighters trading their routes back and forth for several trips, through the real
 * reducer, the real stepper, the real ledger and the real PyBot VM. The pure version of this test is
 * `src/pybot/host/freighterRoutes.test.ts`; this one adds the engine: time, settlement and the books.
 */
import { describe, expect, it } from 'vitest';
import { gameHackBotTurns, gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { testEdge, testNode } from '@/test/hackBotFixtures';
import { HACK_BOT_DWELL_SECONDS } from './hackBotConstants';
import { createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord, HackBotSettlement } from './hackBot.types';
import { createSeededHackBot } from './hackBotTemplates';
import type { FinancialLedgerEntry } from './transitFinancial.types';
import { resolveOfflineProgression } from './offlineProgression';
import { getEdgeTravelMetrics } from './starMapDiscovery';

const START_CREDITS = 1_000_000;
const TICK_SECONDS = 60;

const NAMES: Readonly<Record<string, string>> = {
  sol: 'Sol',
  alpha: 'Alpha Centauri',
  barnard: 'Barnard',
  vega: 'Vega',
  rigel: 'Rigel',
  deneb: 'Deneb',
  altair: 'Altair',
};

const LANES: readonly (readonly [string, string, number])[] = [
  ['sol', 'alpha', 13],
  ['alpha', 'barnard', 6],
  ['barnard', 'sol', 11],
  ['vega', 'rigel', 8],
  ['rigel', 'deneb', 7],
  ['deneb', 'altair', 9],
  ['altair', 'vega', 6],
];

const MARKETS: GameState['portMarkets'] = {
  sol: { IRON: { bid: 12, ask: 14 } },
  alpha: { IRON: { bid: 19, ask: 21 } },
  barnard: { IRON: { bid: 24, ask: 26 } },
  vega: { WATER: { bid: 3, ask: 4 } },
  rigel: { WATER: { bid: 5, ask: 6 } },
  deneb: { WATER: { bid: 9, ask: 10 } },
  altair: { WATER: { bid: 6, ask: 7 } },
};

interface RouteSpec {
  readonly id: string;
  readonly seqId: number;
  readonly stops: readonly string[];
  readonly buyAt: string;
  readonly sellAt: string;
  readonly good: string;
  readonly batch: number;
  readonly settlement: HackBotSettlement;
  readonly firstTurnAtSeconds: number;
}

const ROUTES: readonly RouteSpec[] = [
  {
    id: 'fr-loop',
    seqId: 1,
    stops: ['sol', 'alpha', 'barnard'],
    buyAt: 'sol',
    sellAt: 'barnard',
    good: 'IRON',
    batch: 12,
    settlement: 'player',
    firstTurnAtSeconds: 0,
  },
  {
    id: 'fr-pair',
    seqId: 2,
    stops: ['sol', 'alpha'],
    buyAt: 'sol',
    sellAt: 'alpha',
    good: 'IRON',
    batch: 8,
    settlement: 'skim',
    firstTurnAtSeconds: 10,
  },
  {
    id: 'fr-ring',
    seqId: 3,
    stops: ['vega', 'rigel', 'deneb', 'altair'],
    buyAt: 'vega',
    sellAt: 'deneb',
    good: 'WATER',
    batch: 20,
    settlement: 'dummy',
    firstTurnAtSeconds: 20,
  },
  {
    id: 'fr-path',
    seqId: 4,
    stops: ['vega', 'rigel', 'deneb', 'rigel'],
    buyAt: 'vega',
    sellAt: 'deneb',
    good: 'WATER',
    batch: 6,
    settlement: 'skim',
    firstTurnAtSeconds: 30,
  },
];

function laneSeconds(from: string, to: string): number {
  const lane = LANES.find(([a, b]) => (a === from && b === to) || (a === to && b === from));
  return lane === undefined ? 0 : getEdgeTravelMetrics(lane[2]).durationSeconds;
}

function botOf(spec: RouteSpec): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: spec.id,
      name: spec.id,
      archetype: 'arbitrage',
      seqId: spec.seqId,
      route: spec.stops,
      homePortId: spec.buyAt,
      awayPortId: spec.sellAt,
      symbol: spec.good,
      dummyAccountLabel: 'ACCT-TST-100',
      batchQty: spec.batch,
      firstTurnAtSeconds: spec.firstTurnAtSeconds,
    }),
    hijacked: spec.settlement !== 'dummy',
    settlement: spec.settlement,
  };
}

function worldState(): GameState {
  return {
    ...createInitialGameState('hack-trips'),
    gamePhase: 'STAR_SYSTEM_HUB',
    currentLocationId: 'sol',
    credits: START_CREDITS,
    elapsedSeconds: 0,
    universeNodes: Object.fromEntries(
      Object.entries(NAMES).map(([id, name]) => [id, testNode(id, name)])
    ),
    universeEdges: LANES.map(([from, to, ly]) => testEdge(from, to, ly)),
    portMarkets: MARKETS,
    hackBots: ROUTES.map(botOf),
  };
}

function tick(state: GameState): GameState {
  return gameReducer(state, {
    type: 'TICK',
    payload: {
      deltaMs: TICK_SECONDS * 1000,
      deltaSeconds: TICK_SECONDS,
      destinationHasSpaceport: false,
    },
  });
}

interface Tally {
  readonly visits: readonly { readonly node: string; readonly at: number }[];
  readonly bought: number;
  readonly sold: number;
  readonly sales: number;
}

interface Run {
  readonly state: GameState;
  readonly tallies: Readonly<Record<string, Tally>>;
}

/** The bots as the engine holds them, by id. */
function botsById(state: GameState): ReadonlyMap<string, HackBotRecord> {
  return new Map((state.hackBots ?? []).map((bot) => [bot.id, bot]));
}

function emptyTally(): Tally {
  return { visits: [], bought: 0, sold: 0, sales: 0 };
}

/** Compares a bot before and after one tick: an arrival, a purchase or a sale shows up as a change. */
function observe(before: HackBotRecord, after: HackBotRecord, tally: Tally): Tally {
  const arrived = before.leg !== null && after.leg === null;
  const visits = arrived
    ? [
        ...tally.visits,
        { node: after.nodeId, at: after.nextTurnAtSeconds - HACK_BOT_DWELL_SECONDS },
      ]
    : tally.visits;
  const heldBefore = before.cargo?.qty ?? 0;
  const heldAfter = after.cargo?.qty ?? 0;
  const bought = heldAfter > heldBefore ? heldAfter - heldBefore : 0;
  const sold = heldAfter < heldBefore ? heldBefore - heldAfter : 0;
  return {
    visits,
    bought: tally.bought + bought,
    sold: tally.sold + sold,
    sales: tally.sales + (sold > 0 && heldAfter === 0 ? 1 : 0),
  };
}

function stepRun(run: Run): Run {
  const before = botsById(run.state);
  const state = tick(run.state);
  const tallies = Object.fromEntries(
    [...botsById(state)].map(([id, after]) => {
      const previous = before.get(id);
      const tally = run.tallies[id] ?? emptyTally();
      return [id, previous === undefined ? tally : observe(previous, after, tally)];
    })
  );
  return { state, tallies };
}

function simulate(salesEach: number, start = worldState()): Run {
  const initial: Run = { state: start, tallies: {} };
  const done = (run: Run): boolean =>
    ROUTES.every((spec) => (run.tallies[spec.id]?.sales ?? 0) >= salesEach);
  const loop = (run: Run, left: number): Run =>
    done(run) || left === 0 ? run : loop(stepRun(run), left - 1);
  return loop(initial, 400_000);
}

function ledgerOf(
  state: GameState,
  kind: FinancialLedgerEntry['kind']
): readonly FinancialLedgerEntry[] {
  return state.financialLedger.filter((entry) => entry.kind === kind);
}

function sum(entries: readonly FinancialLedgerEntry[]): number {
  return entries.reduce((total, entry) => total + entry.deltaCredits, 0);
}

function priceOf(node: string, good: string, side: 'bid' | 'ask'): number {
  return MARKETS[node]?.[good]?.[side] ?? 0;
}

function expectedVisits(spec: RouteSpec, count: number): readonly string[] {
  return Array.from({ length: count }, (_, i) => spec.stops[(i + 1) % spec.stops.length] ?? '');
}

describe('several freighters trading their routes back and forth for several trips', () => {
  const run = simulate(5, deepFreeze(worldState()));

  it('runs every freighter through five sales without a fault', () => {
    for (const bot of run.state.hackBots ?? []) {
      expect(bot.status, bot.id).toBe('ACTIVE');
      expect(bot.lastFaultDump, bot.id).toBeUndefined();
      expect(run.tallies[bot.id]?.sales, bot.id).toBeGreaterThanOrEqual(5);
    }
  });

  it('visits the stops of each route in order, lap after lap', () => {
    for (const spec of ROUTES) {
      const nodes = (run.tallies[spec.id]?.visits ?? []).map((visit) => visit.node);
      expect(nodes, spec.id).toEqual(expectedVisits(spec, nodes.length));
      expect(nodes.length, spec.id).toBeGreaterThanOrEqual(4 * spec.stops.length + 1);
    }
  });

  it('lands on each stop exactly the dwell plus the lane flight time after the last one', () => {
    for (const spec of ROUTES) {
      const visits = run.tallies[spec.id]?.visits ?? [];
      const gaps = visits.slice(1).map((visit, index) => {
        const previous = visits[index];
        return previous === undefined
          ? -1
          : visit.at -
              previous.at -
              HACK_BOT_DWELL_SECONDS -
              laneSeconds(previous.node, visit.node);
      });
      expect(gaps.length, spec.id).toBeGreaterThan(0);
      expect(
        gaps.every((gap) => gap === 0),
        spec.id
      ).toBe(true);
    }
  });

  it('conserves cargo: units bought are units sold plus units still held', () => {
    for (const spec of ROUTES) {
      const tally = run.tallies[spec.id] ?? emptyTally();
      const held = botsById(run.state).get(spec.id)?.cargo?.qty ?? 0;
      expect(tally.bought, spec.id).toBe(tally.sold + held);
      expect(held, spec.id).toBeLessThanOrEqual(40);
    }
  });

  it('writes one ledger line per payout and per player-settled purchase, at the quoted prices', () => {
    for (const spec of ROUTES.filter((route) => route.settlement !== 'dummy')) {
      const bid = priceOf(spec.sellAt, spec.good, 'bid');
      const ask = priceOf(spec.buyAt, spec.good, 'ask');
      const expectedPayout =
        spec.settlement === 'player' ? spec.batch * bid : spec.batch * (bid - ask);
      const mine = (entry: FinancialLedgerEntry): boolean => entry.description.includes(spec.id);
      const payouts = ledgerOf(run.state, 'HACK_BOT_PAYOUT').filter(mine);
      const purchases = ledgerOf(run.state, 'HACK_BOT_PURCHASE').filter(mine);
      const sales = run.tallies[spec.id]?.sales ?? 0;
      expect(
        payouts.map((entry) => entry.deltaCredits),
        spec.id
      ).toEqual(Array.from({ length: sales }, () => expectedPayout));
      expect(
        purchases.every((entry) => entry.deltaCredits === -spec.batch * ask),
        spec.id
      ).toBe(true);
      const owed = spec.settlement === 'player' ? [sales, sales + 1] : [0, 0];
      expect(purchases.length, spec.id).toBeGreaterThanOrEqual(owed[0] ?? 0);
      expect(purchases.length, spec.id).toBeLessThanOrEqual(owed[1] ?? 0);
    }
  });

  it('keeps the books: credits move by exactly what the ledger records, and the ledger holds every line', () => {
    expect(run.state.financialLedger.length).toBeLessThan(500);
    expect(run.state.credits).toBe(START_CREDITS + sum(run.state.financialLedger));
    const botLines = [
      ...ledgerOf(run.state, 'HACK_BOT_PAYOUT'),
      ...ledgerOf(run.state, 'HACK_BOT_PURCHASE'),
    ];
    const earned = (run.state.hackBots ?? []).reduce(
      (total, bot) => total + (bot.earnedCredits ?? 0),
      0
    );
    expect(sum(botLines)).toBe(earned);
  });

  it('never touches the dummy-settled bot in the player ledger, and tracks its trades', () => {
    const ring = botsById(run.state).get('fr-ring');
    expect(ring?.earnedCredits ?? 0).toBe(0);
    expect(
      ledgerOf(run.state, 'HACK_BOT_PAYOUT').every((entry) => entry.description.includes('fr-ring'))
    ).toBe(false);
    expect(run.tallies['fr-ring']?.sales).toBeGreaterThanOrEqual(5);
  });

  it('repeats exactly when run again from the same start', () => {
    expect(simulate(5)).toEqual(run);
  });

  it('stays correct over many trips: twenty sales each', () => {
    const long = simulate(20);
    for (const spec of ROUTES) {
      const tally = long.tallies[spec.id] ?? emptyTally();
      const bot = botsById(long.state).get(spec.id);
      expect(bot?.status, spec.id).toBe('ACTIVE');
      expect(tally.sales, spec.id).toBeGreaterThanOrEqual(20);
      expect(tally.bought, spec.id).toBe(tally.sold + (bot?.cargo?.qty ?? 0));
    }
    expect(long.state.credits).toBe(START_CREDITS + sum(long.state.financialLedger));
  });
});

describe('live ticks and offline catch-up', () => {
  const HORIZON_SECONDS = 36_000;

  /** The slice of state freighters and the economy write; energy regen rounds per tick and is not theirs. */
  function fleetSlice(state: GameState) {
    return {
      hackBots: state.hackBots,
      credits: state.credits,
      totalCreditsEarned: state.totalCreditsEarned,
      financialLedger: state.financialLedger,
      hourlyRemainderSeconds: state.hourlyRemainderSeconds,
      elapsedSeconds: state.elapsedSeconds,
    };
  }

  const ticked = Array.from({ length: HORIZON_SECONDS / TICK_SECONDS }).reduce<GameState>(
    (state) => tick(state),
    worldState()
  );

  it('give identical fleet and ledger state after the same span', () => {
    const offline = resolveOfflineProgression(
      worldState(),
      1_000 + HORIZON_SECONDS * 1000,
      1_000,
      false,
      undefined,
      undefined,
      gameHackBotTurns
    );
    expect(fleetSlice(offline.state)).toEqual(fleetSlice(ticked));
    expect(ticked.financialLedger.length).toBeGreaterThan(0);
  });

  it('give identical state however the span is chunked', () => {
    const coarse = Array.from({ length: HORIZON_SECONDS / 3600 }).reduce<GameState>(
      (state) =>
        gameReducer(state, {
          type: 'TICK',
          payload: { deltaMs: 3_600_000, deltaSeconds: 3600, destinationHasSpaceport: false },
        }),
      worldState()
    );
    expect(fleetSlice(coarse)).toEqual(fleetSlice(ticked));
  });
});
