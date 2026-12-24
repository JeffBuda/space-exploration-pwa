/**
 * Freighters seeded at universe creation. Every Spaceport gets two freighters, up to `MAX_FREIGHTERS`
 * in all: a bigger map fills the fleet from a seeded shuffle of its Spaceports, so the freighters
 * spread over the map. Each one picks an away port by seed, plans the shortest lane route there and
 * back, and buys the element with the widest spread between the two ports' prices. A universe that
 * seeds fewer than `MIN_FREIGHTERS` gets extra freighters on the ports that do have a route. A trip is
 * at most `MAX_ROUTE_HOPS` lanes, so a freighter stays near home on a big map. Routes,
 * symbols and account labels all come from `originalSeed`, so the same seed always seeds the same
 * freighters.
 */
import { lookup } from '@/lib/records';
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import { createSeededHackBot } from './hackBotTemplates';
import type { HackBotRecord } from './hackBot.types';
import type { PortListings } from './portMarket.types';
import { generatePortMarkets } from './portMarkets';
import type { RouteEdge, StarNode } from './mapTypes';
import { findShortestPath } from './routeEngine';
import {
  HACK_BOT_FIRST_TURN_WINDOW_SECONDS,
  MAX_FREIGHTERS,
  MAX_ROUTE_HOPS,
  MIN_FREIGHTERS,
} from './hackBotConstants';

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

interface Reach {
  readonly seen: ReadonlySet<string>;
  readonly frontier: ReadonlySet<string>;
}

/** Every node within `maxHops` lanes of `fromId`, found one lane layer at a time. */
function nodesWithin(
  edges: readonly RouteEdge[],
  fromId: string,
  maxHops: number
): ReadonlySet<string> {
  const start: Reach = { seen: new Set([fromId]), frontier: new Set([fromId]) };
  return Array.from({ length: maxHops }).reduce<Reach>(({ seen, frontier }) => {
    const next = new Set(
      edges
        .flatMap((edge) => {
          if (frontier.has(edge.sourceId)) return [edge.targetId];
          return frontier.has(edge.targetId) ? [edge.sourceId] : [];
        })
        .filter((nodeId) => !seen.has(nodeId))
    );
    return { seen: new Set([...seen, ...next]), frontier: next };
  }, start).seen;
}

/**
 * The first candidate, in order, that a freighter can trade with: a profitable element, and a lane
 * route of at most `MAX_ROUTE_HOPS`. The cheap tests run first, because a route search is costly on a big map.
 */
function planRoute(
  input: HackBotSeedInput,
  listings: PortListings,
  homePortId: string,
  candidates: readonly string[]
): PlannedRoute | null {
  const near = nodesWithin(input.universeEdges, homePortId, MAX_ROUTE_HOPS);
  return candidates
    .filter((awayPortId) => near.has(awayPortId))
    .reduce<PlannedRoute | null>((found, awayPortId) => {
      if (found !== null) return found;
      const symbol = bestSpreadSymbol(listings, homePortId, awayPortId);
      if (symbol === null) return null;
      const path = findShortestPath(input.universeEdges, homePortId, awayPortId);
      if (path === null || path.length - 1 > MAX_ROUTE_HOPS) return null;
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

interface RankedPort {
  readonly portId: string;
  readonly rank: number;
}

function drawsEarlier(other: RankedPort, own: RankedPort): boolean {
  return other.rank < own.rank || (other.rank === own.rank && other.portId < own.portId);
}

/** The ports in a seeded shuffle, so a capped fleet is spread over the map instead of crowding its first nodes. */
function shuffledPorts(originalSeed: string, ports: readonly string[]): readonly string[] {
  const ranked = ports.map((portId): RankedPort => ({
    portId,
    rank: createScopedRng(`${originalSeed}::hack-bot-rank::${portId}`)(),
  }));
  const positions = ranked.map((own) => ({
    portId: own.portId,
    position: ranked.filter((other) => drawsEarlier(other, own)).length,
  }));
  return Array.from({ length: ports.length }, (_, position) => {
    return positions.find((entry) => entry.position === position)?.portId ?? '';
  }).filter((portId) => portId !== '');
}

function portSlots(portIndex: number, homePortId: string): readonly FreighterSlot[] {
  return Array.from({ length: FREIGHTERS_PER_PORT }, (_, index) => ({
    homePortId,
    copy: index + 1,
    ordinal: portIndex * FREIGHTERS_PER_PORT + index + 1,
  }));
}

/**
 * The base fleet: two freighters per Spaceport, taking ports in shuffled order until the fleet holds
 * `MAX_FREIGHTERS`, then put back in node order. A map with room for everyone seeds every port.
 */
function seedBaseFleet(
  input: HackBotSeedInput,
  listings: PortListings,
  ports: readonly string[]
): readonly HackBotRecord[] {
  const filled = shuffledPorts(input.originalSeed, ports).reduce<readonly HackBotRecord[]>(
    (fleet, homePortId) => {
      if (fleet.length >= MAX_FREIGHTERS) return fleet;
      const seeded = seedSlots(
        input,
        listings,
        ports,
        portSlots(ports.indexOf(homePortId), homePortId)
      );
      return [...fleet, ...seeded.slice(0, MAX_FREIGHTERS - fleet.length)];
    },
    []
  );
  return ports
    .flatMap((homePortId, portIndex) => portSlots(portIndex, homePortId))
    .flatMap((slot) => filled.filter((bot) => bot.seqId === slot.ordinal));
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
 * Two freighters per Spaceport, topped up to `MIN_FREIGHTERS` and held to `MAX_FREIGHTERS`. A port
 * with no reachable, profitable trade partner seeds none, and a universe with no profitable route
 * seeds none at all: with few Spaceports the ask-to-bid gap can swallow every price difference.
 */
export function seedHackBots(input: HackBotSeedInput): readonly HackBotRecord[] {
  const listings = generatePortMarkets({
    originalSeed: input.originalSeed,
    universeNodes: input.universeNodes,
  });
  const ports = Object.values(input.universeNodes)
    .filter((node) => node.hasSpaceport)
    .map((node) => node.id);
  const base = seedBaseFleet(input, listings, ports);
  if (base.length >= MIN_FREIGHTERS) return base;
  const routedPorts = ports.filter((portId) => base.some((bot) => bot.homePortId === portId));
  const extra = extraSlots(
    routedPorts,
    ports.length * FREIGHTERS_PER_PORT + 1,
    MIN_FREIGHTERS - base.length
  );
  return [...base, ...seedSlots(input, listings, ports, extra)];
}
