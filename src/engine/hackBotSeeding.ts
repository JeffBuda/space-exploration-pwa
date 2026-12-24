/**
 * Freighters seeded at universe creation. Every Spaceport gets two freighters. Each one picks an
 * away port by seed, flies the shortest lane route there and back, and buys the element with the
 * widest spread between the two ports' prices. Routes, symbols, account labels and scripts all come
 * from `originalSeed`, so the same seed always seeds the same freighters.
 */
import { lookup } from '@/lib/records';
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import { createSeededHackBot } from './hackBotTemplates';
import type { HackBotRecord } from './hackBot.types';
import type { PortListings } from './portMarket.types';
import { generatePortMarkets } from './portMarkets';
import type { RouteEdge, StarNode } from './mapTypes';
import { findShortestPath } from './routeEngine';
import { routePeriodSeconds } from './hackBotRoute';

export const FREIGHTERS_PER_PORT = 2;

const ACCOUNT_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface HackBotSeedInput {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
}

interface FreighterSlot {
  readonly homePortId: string;
  /** Which of the port's freighters this is, 1-based. */
  readonly copy: number;
  /** Position across the whole universe, 1-based; names the freighter. */
  readonly ordinal: number;
}

interface PlannedRoute {
  readonly awayPortId: string;
  readonly loop: readonly string[];
  readonly symbol: string;
}

/** The loop a freighter flies: the outbound lane path, then the same nodes back, without repeating the ends. */
export function loopOfPath(path: readonly string[]): readonly string[] {
  const inner = path.slice(1, -1);
  return [...path, ...inner.reduceRight<string[]>((acc, nodeId) => [...acc, nodeId], [])];
}

/** The element with the widest positive spread from the home ask to the away bid; ties go to the lower symbol. A pair with no profitable element yields `null`. */
export function bestSpreadSymbol(
  listings: PortListings,
  homePortId: string,
  awayPortId: string
): string | null {
  const home = lookup(listings, homePortId) ?? {};
  const away = lookup(listings, awayPortId) ?? {};
  const spreads = Object.keys(home).flatMap((symbol) => {
    const sellQuote = lookup(away, symbol);
    const buyQuote = lookup(home, symbol);
    return sellQuote && buyQuote ? [{ symbol, profit: sellQuote.bid - buyQuote.ask }] : [];
  });
  const best = spreads.reduce<{ readonly symbol: string; readonly profit: number } | null>(
    (current, candidate) =>
      current === null ||
      candidate.profit > current.profit ||
      (candidate.profit === current.profit && candidate.symbol < current.symbol)
        ? candidate
        : current,
    null
  );
  return best !== null && best.profit > 0 ? best.symbol : null;
}

function planRoute(
  input: HackBotSeedInput,
  listings: PortListings,
  homePortId: string,
  candidates: readonly string[]
): PlannedRoute | null {
  return candidates.reduce<PlannedRoute | null>((found, awayPortId) => {
    if (found !== null) return found;
    const path = findShortestPath(input.universeEdges, homePortId, awayPortId);
    const symbol = bestSpreadSymbol(listings, homePortId, awayPortId);
    if (path === null || symbol === null) return null;
    return { awayPortId, loop: loopOfPath(path), symbol };
  }, null);
}

/** The away ports in a seeded rotation, so every candidate is tried once before giving up. */
function rotatedAwayPorts(rng: SeededRng, ports: readonly string[], homePortId: string): string[] {
  const others = ports.filter((portId) => portId !== homePortId);
  if (others.length === 0) return [];
  const start = randomIntInclusive(rng, 0, others.length - 1);
  return others.map((_, offset) => others[(start + offset) % others.length] ?? homePortId);
}

function dummyAccountLabel(rng: SeededRng): string {
  const letters = Array.from({ length: 3 }, () =>
    ACCOUNT_LETTERS.charAt(randomIntInclusive(rng, 0, ACCOUNT_LETTERS.length - 1))
  ).join('');
  return `ACCT-${letters}-${randomIntInclusive(rng, 100, 999)}`;
}

function seedFreighter(
  input: HackBotSeedInput,
  listings: PortListings,
  ports: readonly string[],
  slot: FreighterSlot
): HackBotRecord | null {
  const rng = createScopedRng(`${input.originalSeed}::hack-bot::${slot.homePortId}::${slot.copy}`);
  const route = planRoute(
    input,
    listings,
    slot.homePortId,
    rotatedAwayPorts(rng, ports, slot.homePortId)
  );
  if (route === null) return null;
  const label = dummyAccountLabel(rng);
  const batchQty = randomIntInclusive(rng, 5, 25);
  const period = routePeriodSeconds(route.loop, input.universeEdges);
  const phaseSeconds = period > 0 ? randomIntInclusive(rng, 0, period - 1) : 0;
  return createSeededHackBot({
    id: `freighter-${slot.homePortId}-${slot.copy}`,
    name: `Freighter Bot ${slot.ordinal}`,
    archetype: 'arbitrage',
    homePortId: slot.homePortId,
    awayPortId: route.awayPortId,
    symbol: route.symbol,
    dummyAccountLabel: label,
    batchQty,
    route: route.loop,
    phaseSeconds,
  });
}

/** Two freighters per Spaceport, in node order. A port with no reachable trade partner seeds none. */
export function seedHackBots(input: HackBotSeedInput): readonly HackBotRecord[] {
  const listings = generatePortMarkets({
    originalSeed: input.originalSeed,
    universeNodes: input.universeNodes,
  });
  const ports = Object.values(input.universeNodes)
    .filter((node) => node.hasSpaceport)
    .map((node) => node.id);
  const slots = ports.flatMap((homePortId, portIndex) =>
    Array.from({ length: FREIGHTERS_PER_PORT }, (_, index) => ({
      homePortId,
      copy: index + 1,
      ordinal: portIndex * FREIGHTERS_PER_PORT + index + 1,
    }))
  );
  return slots.flatMap((slot) => {
    const bot = seedFreighter(input, listings, ports, slot);
    return bot === null ? [] : [bot];
  });
}
