import { describe, expect, it } from 'vitest';
import { seededRandom, type RandomState } from '../vm/random/mersenne';
import type { JsonObject } from '../runner/state';
import {
  runFreighterScript,
  type FreighterCommand,
  type FreighterHostContext,
  type FreighterLaneSnapshot,
  type FreighterQuoteSnapshot,
} from './freighterHost';

/** Flight seconds of each lane, both ways. */
const LANE_SECONDS: Readonly<Record<string, number>> = {
  'sol>alpha': 7800,
  'alpha>sol': 7800,
  'alpha>barnard': 3900,
  'barnard>alpha': 3900,
  'barnard>sol': 6900,
  'sol>barnard': 6900,
  'vega>rigel': 5000,
  'rigel>vega': 5000,
  'rigel>deneb': 4000,
  'deneb>rigel': 4000,
  'deneb>altair': 4500,
  'altair>deneb': 4500,
  'altair>vega': 3500,
  'vega>altair': 3500,
};

const PORT_QUOTES: Readonly<Record<string, readonly FreighterQuoteSnapshot[]>> = {
  sol: [{ symbol: 'IRON', bid: 12, ask: 14 }],
  alpha: [{ symbol: 'IRON', bid: 19, ask: 21 }],
  barnard: [{ symbol: 'IRON', bid: 24, ask: 26 }],
  vega: [{ symbol: 'WATER', bid: 3, ask: 4 }],
  rigel: [{ symbol: 'WATER', bid: 5, ask: 6 }],
  deneb: [{ symbol: 'WATER', bid: 9, ask: 10 }],
  altair: [{ symbol: 'WATER', bid: 6, ask: 7 }],
};

const DWELL_SECONDS = 120;
const MAX_RUNS_PER_VISIT = 6;
const CAPACITY = 40;
const START_CREDITS = 1000;

interface RouteSpec {
  readonly id: string;
  readonly stops: readonly string[];
  readonly buyAt: string;
  readonly sellAt: string;
  readonly good: string;
  readonly batch: number;
}

const ROUTES: readonly RouteSpec[] = [
  {
    id: 'fr-loop',
    stops: ['sol', 'alpha', 'barnard'],
    buyAt: 'sol',
    sellAt: 'barnard',
    good: 'IRON',
    batch: 12,
  },
  { id: 'fr-pair', stops: ['sol', 'alpha'], buyAt: 'sol', sellAt: 'alpha', good: 'IRON', batch: 8 },
  {
    id: 'fr-ring',
    stops: ['vega', 'rigel', 'deneb', 'altair'],
    buyAt: 'vega',
    sellAt: 'deneb',
    good: 'WATER',
    batch: 20,
  },
];

function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function secondsBetween(from: string, to: string): number {
  return LANE_SECONDS[`${from}>${to}`] ?? 0;
}

/** The script the game would hand a freighter: every hop of the route written down, then the logic that follows it. */
function routeScript(spec: RouteSpec): string {
  const hops = spec.stops.map((from, index) => {
    const to = spec.stops[(index + 1) % spec.stops.length] ?? from;
    return `#   hop ${index + 1}: ${from} -> ${to}   ${duration(secondsBetween(from, to))}`;
  });
  return [
    `# Freighter ${spec.id}: ${spec.stops.length} hops per lap.`,
    ...hops,
    'from pybot.v1.freighter import route, trade',
    '',
    `STOPS = [${spec.stops.map((stop) => `"${stop}"`).join(', ')}]`,
    `BUY_AT = "${spec.buyAt}"`,
    `SELL_AT = "${spec.sellAt}"`,
    `GOOD = "${spec.good}"`,
    `BATCH = ${spec.batch}`,
    '',
    'def main():',
    '    here = route.here()',
    '    if here == SELL_AT and trade.held(GOOD) > 0:',
    '        return trade.sell_all(GOOD)',
    '    if here == BUY_AT and trade.held(GOOD) == 0:',
    '        return trade.buy(GOOD, BATCH)',
    '    return route.depart(STOPS[(STOPS.index(here) + 1) % len(STOPS)])',
    '',
  ].join('\n');
}

interface Freighter {
  readonly spec: RouteSpec;
  readonly source: string;
  readonly nodeId: string;
  readonly cargoQty: number;
  readonly credits: number;
  readonly arrival: { readonly to: string; readonly at: number } | null;
  readonly readyAt: number;
  readonly memory: JsonObject;
  readonly rng: RandomState;
  readonly fault: string | null;
  readonly visits: readonly { readonly node: string; readonly at: number }[];
  readonly bought: number;
  readonly sold: number;
  readonly spent: number;
  readonly earned: number;
  readonly sales: number;
}

function launch(spec: RouteSpec, index: number): Freighter {
  return {
    spec,
    source: routeScript(spec),
    nodeId: spec.buyAt,
    cargoQty: 0,
    credits: START_CREDITS,
    arrival: null,
    readyAt: 0,
    memory: {},
    rng: seededRandom(index + 1),
    fault: null,
    visits: [],
    bought: 0,
    sold: 0,
    spent: 0,
    earned: 0,
    sales: 0,
  };
}

function lanesFrom(nodeId: string): readonly FreighterLaneSnapshot[] {
  return Object.entries(LANE_SECONDS)
    .filter(([key]) => key.startsWith(`${nodeId}>`))
    .map(([key, travelSeconds]) => ({
      toNodeId: key.slice(nodeId.length + 1),
      toName: key.slice(nodeId.length + 1),
      distanceLY: 1,
      travelSeconds,
    }));
}

function contextOf(freighter: Freighter): FreighterHostContext {
  return {
    botId: freighter.spec.id,
    nodeId: freighter.nodeId,
    nodeName: freighter.nodeId,
    cargoSymbol: freighter.cargoQty > 0 ? freighter.spec.good : null,
    cargoQty: freighter.cargoQty,
    capacity: CAPACITY,
    quotes: PORT_QUOTES[freighter.nodeId] ?? [],
    lanes: lanesFrom(freighter.nodeId),
  };
}

function priceOf(freighter: Freighter, side: 'bid' | 'ask'): number {
  return (
    PORT_QUOTES[freighter.nodeId]?.find((quote) => quote.symbol === freighter.spec.good)?.[side] ??
    0
  );
}

function applyCommand(freighter: Freighter, command: FreighterCommand, now: number): Freighter {
  if (command.kind === 'buy') {
    const cost = command.qty * priceOf(freighter, 'ask');
    return {
      ...freighter,
      cargoQty: freighter.cargoQty + command.qty,
      credits: freighter.credits - cost,
      bought: freighter.bought + command.qty,
      spent: freighter.spent + cost,
    };
  }
  if (command.kind === 'sell') {
    const income = command.qty * priceOf(freighter, 'bid');
    return {
      ...freighter,
      cargoQty: freighter.cargoQty - command.qty,
      credits: freighter.credits + income,
      sold: freighter.sold + command.qty,
      earned: freighter.earned + income,
      sales: freighter.sales + 1,
    };
  }
  const seconds = secondsBetween(freighter.nodeId, command.toNodeId);
  return seconds > 0
    ? { ...freighter, arrival: { to: command.toNodeId, at: now + seconds } }
    : { ...freighter, fault: `no lane ${freighter.nodeId} -> ${command.toNodeId}` };
}

function turn(freighter: Freighter, now: number, runsLeft: number): Freighter {
  if (runsLeft === 0 || freighter.fault !== null || freighter.arrival !== null) {
    return freighter;
  }
  const result = runFreighterScript(contextOf(freighter), freighter.source, {
    memory: freighter.memory,
    rng: freighter.rng,
  });
  if (!result.ok) {
    return { ...freighter, fault: result.fault?.message ?? 'fault' };
  }
  const kept = { ...freighter, memory: result.memory, rng: result.rng };
  return result.command === null
    ? kept
    : turn(applyCommand(kept, result.command, now), now, runsLeft - 1);
}

function nextEventAt(freighters: readonly Freighter[]): number | undefined {
  const times = freighters
    .filter((freighter) => freighter.fault === null)
    .map((freighter) => freighter.arrival?.at ?? freighter.readyAt);
  return times.length === 0 ? undefined : Math.min(...times);
}

function atTime(freighter: Freighter, now: number): Freighter {
  if (freighter.fault !== null) {
    return freighter;
  }
  if (freighter.arrival !== null) {
    return freighter.arrival.at > now
      ? freighter
      : {
          ...freighter,
          nodeId: freighter.arrival.to,
          arrival: null,
          readyAt: now + DWELL_SECONDS,
          visits: [...freighter.visits, { node: freighter.arrival.to, at: now }],
        };
  }
  return freighter.readyAt > now ? freighter : turn(freighter, now, MAX_RUNS_PER_VISIT);
}

interface World {
  readonly now: number;
  readonly freighters: readonly Freighter[];
}

function advance(world: World): World {
  const at = nextEventAt(world.freighters);
  return at === undefined
    ? world
    : { now: at, freighters: world.freighters.map((freighter) => atTime(freighter, at)) };
}

function runUntil(world: World, done: (world: World) => boolean, eventsLeft = 5000): World {
  return done(world) || eventsLeft === 0 ? world : runUntil(advance(world), done, eventsLeft - 1);
}

function simulate(sales: number): World {
  const start: World = { now: 0, freighters: ROUTES.map(launch) };
  return runUntil(start, (world) =>
    world.freighters.every((f) => f.sales >= sales || f.fault !== null)
  );
}

function expectedVisits(spec: RouteSpec, count: number): readonly string[] {
  return Array.from({ length: count }, (_, i) => spec.stops[(i + 1) % spec.stops.length] ?? '');
}

describe('several freighters trading their routes back and forth for several trips', () => {
  const world = simulate(5);

  it('runs every freighter through five sales without a fault', () => {
    for (const freighter of world.freighters) {
      expect(freighter.fault, freighter.spec.id).toBeNull();
      expect(freighter.sales, freighter.spec.id).toBeGreaterThanOrEqual(5);
    }
  });

  it('visits the stops of each route in order, lap after lap', () => {
    for (const freighter of world.freighters) {
      const nodes = freighter.visits.map((visit) => visit.node);
      expect(nodes, freighter.spec.id).toEqual(expectedVisits(freighter.spec, nodes.length));
      expect(nodes.length, freighter.spec.id).toBeGreaterThanOrEqual(
        5 * freighter.spec.stops.length - 1
      );
    }
  });

  it('lands on each stop exactly the dwell plus the lane flight time after the last one', () => {
    for (const freighter of world.freighters) {
      const gaps = freighter.visits.slice(1).map((visit, index) => {
        const previous = freighter.visits[index];
        return previous === undefined
          ? -1
          : visit.at - previous.at - DWELL_SECONDS - secondsBetween(previous.node, visit.node);
      });
      expect(gaps.length, freighter.spec.id).toBeGreaterThan(0);
      expect(
        gaps.every((gap) => gap === 0),
        freighter.spec.id
      ).toBe(true);
    }
  });

  it('conserves cargo: units bought are units sold plus units still held', () => {
    for (const freighter of world.freighters) {
      expect(freighter.bought, freighter.spec.id).toBe(freighter.sold + freighter.cargoQty);
      expect(freighter.cargoQty, freighter.spec.id).toBeLessThanOrEqual(CAPACITY);
    }
  });

  it('keeps the books: credits move by exactly what was earned minus what was spent', () => {
    for (const freighter of world.freighters) {
      expect(freighter.credits, freighter.spec.id).toBe(
        START_CREDITS + freighter.earned - freighter.spent
      );
    }
  });

  it('makes a profit on every trip of a profitable route', () => {
    for (const freighter of world.freighters) {
      const profitPerTrip =
        (priceAtSell(freighter.spec) - priceAtBuy(freighter.spec)) * freighter.spec.batch;
      expect(
        freighter.earned - freighter.spent + freighter.cargoQty * priceAtBuy(freighter.spec),
        freighter.spec.id
      ).toBe(freighter.sales * profitPerTrip);
    }
  });

  it('repeats exactly when run again from the same start', () => {
    expect(simulate(5)).toEqual(world);
  });

  it('stays correct over many trips: twenty sales each', () => {
    const long = simulate(20);
    for (const freighter of long.freighters) {
      expect(freighter.fault, freighter.spec.id).toBeNull();
      expect(freighter.bought, freighter.spec.id).toBe(freighter.sold + freighter.cargoQty);
    }
  });
});

function priceAtBuy(spec: RouteSpec): number {
  return PORT_QUOTES[spec.buyAt]?.find((quote) => quote.symbol === spec.good)?.ask ?? 0;
}

function priceAtSell(spec: RouteSpec): number {
  return PORT_QUOTES[spec.sellAt]?.find((quote) => quote.symbol === spec.good)?.bid ?? 0;
}
