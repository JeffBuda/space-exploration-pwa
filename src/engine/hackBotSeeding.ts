/**
 * Freighters seeded at universe creation. Every Spaceport gets two freighters. Each one picks an
 * away port by seed, plans the shortest lane route there and back, and buys the element with the
 * widest spread between the two ports' prices. A universe that seeds fewer than `MIN_FREIGHTERS` gets
 * extra freighters on the ports that do have a route. Routes, symbols and account labels all come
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
import { HACK_BOT_FIRST_TURN_WINDOW_SECONDS, MIN_FREIGHTERS } from './hackBotConstants';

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
  const firstTurnAtSeconds = randomIntInclusive(rng, 0, HACK_BOT_FIRST_TURN_WINDOW_SECONDS - 1);
  return createSeededHackBot({
    id: `freighter-${slot.homePortId}-${slot.copy}`,
    name: `Freighter Bot ${slot.ordinal}`,
    seqId: slot.ordinal,
    archetype: 'arbitrage',
    homePortId: slot.homePortId,
    awayPortId: route.awayPortId,
    symbol: route.symbol,
    dummyAccountLabel: label,
    batchQty,
    route: route.loop,
    firstTurnAtSeconds,
  });
}

function seedSlots(
  input: HackBotSeedInput,
  listings: PortListings,
  ports: readonly string[],
  slots: readonly FreighterSlot[]
): readonly HackBotRecord[] {
  return slots.flatMap((slot) => {
    const bot = seedFreighter(input, listings, ports, slot);
    return bot === null ? [] : [bot];
  });
}

/** Extra freighters, spread round-robin over the ports that already have a route, numbered after the base ones. */
function extraSlots(
  routedPorts: readonly string[],
  firstOrdinal: number,
  count: number
): readonly FreighterSlot[] {
  if (routedPorts.length === 0) return [];
  return Array.from({ length: count }, (_, index) => ({
    homePortId: routedPorts[index % routedPorts.length] ?? '',
    copy: FREIGHTERS_PER_PORT + 1 + Math.floor(index / routedPorts.length),
    ordinal: firstOrdinal + index,
  }));
}

/**
 * Two freighters per Spaceport, in node order, topped up to `MIN_FREIGHTERS`. A port with no
 * reachable, profitable trade partner seeds none, and a universe with no profitable route seeds none
 * at all: with few Spaceports the ask-to-bid gap can swallow every price difference.
 */
export function seedHackBots(input: HackBotSeedInput): readonly HackBotRecord[] {
  const listings = generatePortMarkets({
    originalSeed: input.originalSeed,
    universeNodes: input.universeNodes,
  });
  const ports = Object.values(input.universeNodes)
    .filter((node) => node.hasSpaceport)
    .map((node) => node.id);
  const baseSlots = ports.flatMap((homePortId, portIndex) =>
    Array.from({ length: FREIGHTERS_PER_PORT }, (_, index) => ({
      homePortId,
      copy: index + 1,
      ordinal: portIndex * FREIGHTERS_PER_PORT + index + 1,
    }))
  );
  const base = seedSlots(input, listings, ports, baseSlots);
  if (base.length >= MIN_FREIGHTERS) return base;
  const routedPorts = ports.filter((portId) => base.some((bot) => bot.homePortId === portId));
  const extra = extraSlots(routedPorts, baseSlots.length + 1, MIN_FREIGHTERS - base.length);
  return [...base, ...seedSlots(input, listings, ports, extra)];
}
