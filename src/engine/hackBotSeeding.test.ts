import { describe, expect, it } from 'vitest';
import { generateUniverseFromSeed } from './universeGenerator';
import type { PortListings } from './portMarket.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { FREIGHTERS_PER_PORT, bestSpreadSymbol, loopOfPath, seedHackBots } from './hackBotSeeding';
import {
  HACK_BOT_FIRST_TURN_WINDOW_SECONDS,
  MAX_FREIGHTERS,
  MAX_ROUTE_HOPS,
  MIN_FREIGHTERS,
} from './hackBotConstants';
import { defaultScriptOf } from './hackBotTemplates';
import { generatePortMarkets } from './portMarkets';
import { lookup } from '@/lib/records';
import { gridUniverse } from '@/test/gridUniverse';

const UNIVERSE = generateUniverseFromSeed('hack-bot-seed');
const PORT_IDS = Object.values(UNIVERSE.universeNodes)
  .filter((node) => node.hasSpaceport)
  .map((node) => node.id);

function hasLane(edges: readonly RouteEdge[], fromId: string, toId: string): boolean {
  return edges.some(
    (edge) =>
      (edge.sourceId === fromId && edge.targetId === toId) ||
      (edge.sourceId === toId && edge.targetId === fromId)
  );
}

describe('loopOfPath', () => {
  it('returns a direct trip as there and back', () => {
    expect(loopOfPath(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('retraces an intermediate hop on the way back', () => {
    expect(loopOfPath(['a', 'x', 'b'])).toEqual(['a', 'x', 'b', 'x']);
  });

  it('keeps a single node as its own loop', () => {
    expect(loopOfPath(['a'])).toEqual(['a']);
  });
});

describe('bestSpreadSymbol', () => {
  const listings: PortListings = {
    home: {
      ORE: { bid: 5, ask: 10 },
      GOLD: { bid: 40, ask: 50 },
    },
    away: {
      ORE: { bid: 30, ask: 35 },
      GOLD: { bid: 42, ask: 60 },
      TIN: { bid: 99, ask: 100 },
    },
  };

  it('picks the element with the widest home-ask to away-bid spread', () => {
    expect(bestSpreadSymbol(listings, 'home', 'away')).toBe('ORE');
  });

  it('breaks a tie toward the lower symbol', () => {
    const tied: PortListings = {
      home: { BBB: { bid: 1, ask: 2 }, AAA: { bid: 1, ask: 2 } },
      away: { BBB: { bid: 5, ask: 6 }, AAA: { bid: 5, ask: 6 } },
    };
    expect(bestSpreadSymbol(tied, 'home', 'away')).toBe('AAA');
  });

  it('finds nothing when no element sells for more than it costs', () => {
    const losing: PortListings = {
      home: { ORE: { bid: 5, ask: 40 }, TIN: { bid: 5, ask: 40 } },
      away: { ORE: { bid: 30, ask: 35 }, TIN: { bid: 38, ask: 39 } },
    };
    expect(bestSpreadSymbol(losing, 'home', 'away')).toBeNull();
  });

  it('finds nothing when the two ports share no element', () => {
    expect(
      bestSpreadSymbol({ home: {}, away: { TIN: { bid: 9, ask: 10 } } }, 'home', 'away')
    ).toBeNull();
  });
});

describe('seedHackBots', () => {
  const SEEDED = seedHackBots({
    originalSeed: UNIVERSE.originalSeed,
    universeNodes: UNIVERSE.universeNodes,
    universeEdges: UNIVERSE.universeEdges,
  });

  it('seeds at least two freighters at each Spaceport that has a profitable partner, and none elsewhere', () => {
    expect(PORT_IDS.length).toBeGreaterThan(1);
    expect(SEEDED.length).toBeGreaterThan(0);
    PORT_IDS.forEach((portId) => {
      const count = SEEDED.filter((bot) => bot.homePortId === portId).length;
      expect(count === 0 || count >= FREIGHTERS_PER_PORT).toBe(true);
    });
  });

  it('tops a small universe up to the floor when it has at least one profitable route', () => {
    const counts = ['hack-bot-seed', 'a', 'b', 'c', 'd', 'e', 'andromeda', 'x1', 'x3'].map(
      (seed) => {
        const universe = generateUniverseFromSeed(seed);
        return seedHackBots({
          originalSeed: universe.originalSeed,
          universeNodes: universe.universeNodes,
          universeEdges: universe.universeEdges,
        }).length;
      }
    );
    counts.forEach((count) => {
      expect(count).toBeGreaterThanOrEqual(MIN_FREIGHTERS);
    });
  });

  it('seeds nothing where no pair of ports is profitable, which a larger universe would not have', () => {
    const universe = generateUniverseFromSeed('sol');
    const twoPorts = Object.fromEntries(
      Object.entries(universe.universeNodes).map(([id, node]) => [
        id,
        { ...node, hasSpaceport: id === 'sol' || id === 'sys-003' },
      ])
    );
    expect(
      seedHackBots({
        originalSeed: universe.originalSeed,
        universeNodes: twoPorts,
        universeEdges: universe.universeEdges,
      })
    ).toEqual([]);
  });

  it('gives each freighter a unique id, name and ordinal that orders its turns', () => {
    expect(new Set(SEEDED.map((bot) => bot.id)).size).toBe(SEEDED.length);
    expect(new Set(SEEDED.map((bot) => bot.name)).size).toBe(SEEDED.length);
    expect(new Set(SEEDED.map((bot) => bot.seqId)).size).toBe(SEEDED.length);
  });

  it('in a universe with a profitable pair, only seeds freighters whose element sells for more than it costs', () => {
    const listings = generatePortMarkets({
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
    });
    SEEDED.forEach((bot) => {
      const buy = lookup(lookup(listings, bot.homePortId) ?? {}, bot.symbol);
      const sell = lookup(lookup(listings, bot.awayPortId) ?? {}, bot.symbol);
      expect((sell?.bid ?? 0) - (buy?.ask ?? 0)).toBeGreaterThan(0);
    });
  });

  it('is the same for the same seed', () => {
    const input = {
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
      universeEdges: UNIVERSE.universeEdges,
    };
    expect(seedHackBots(input)).toEqual(seedHackBots(input));
  });

  it('gives every freighter a loop that runs home to away and back over real lanes', () => {
    SEEDED.forEach((bot) => {
      expect(bot.route[0]).toBe(bot.homePortId);
      expect(bot.route).toContain(bot.awayPortId);
      bot.route.forEach((nodeId, index) => {
        const next = bot.route[(index + 1) % bot.route.length] ?? nodeId;
        expect(hasLane(UNIVERSE.universeEdges, nodeId, next)).toBe(true);
      });
    });
  });

  it('starts every freighter docked at home, empty, with a staggered first turn and no route clock', () => {
    SEEDED.forEach((bot) => {
      expect(bot).toMatchObject({
        nodeId: bot.homePortId,
        leg: null,
        cargo: null,
        settlement: 'dummy',
        turnsRun: 0,
      });
      expect(bot.nextTurnAtSeconds).toBeGreaterThanOrEqual(0);
      expect(bot.nextTurnAtSeconds).toBeLessThan(HACK_BOT_FIRST_TURN_WINDOW_SECONDS);
      expect('phaseSeconds' in bot).toBe(false);
    });
  });

  it('gives each freighter a generated script for its own ports, naming every hop', () => {
    const bot = SEEDED[0];
    expect(bot).toBeDefined();
    if (bot === undefined) return;
    const script = defaultScriptOf(bot, UNIVERSE);
    expect(bot.armedScriptSource).toBeUndefined();
    expect(script).toContain('from pybot.v1.freighter import log, notes, route, trade');
    expect(script).toContain(`BUY_AT = ${JSON.stringify(bot.homePortId)}`);
    expect(script).toContain(`SELL_AT = ${JSON.stringify(bot.awayPortId)}`);
    expect(script.match(/^# {3}hop \d+:/gm)).toHaveLength(bot.route.length);
    expect(bot.dummyAccountLabel).toMatch(/^ACCT-[A-Z]{3}-\d{3}$/);
    expect(bot.hijacked).toBe(false);
    expect(bot.status).toBe('ACTIVE');
  });

  it('seeds nothing when no node is a Spaceport', () => {
    const nodes: Readonly<Record<string, StarNode>> = Object.fromEntries(
      Object.entries(UNIVERSE.universeNodes).map(([id, node]) => [
        id,
        { ...node, hasSpaceport: false },
      ])
    );
    expect(
      seedHackBots({
        originalSeed: 'x',
        universeNodes: nodes,
        universeEdges: UNIVERSE.universeEdges,
      })
    ).toEqual([]);
  });

  it('seeds a port with no reachable partner no freighter', () => {
    const lonely = PORT_IDS[0] ?? 'sol';
    const bots = seedHackBots({
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
      universeEdges: UNIVERSE.universeEdges.filter(
        (edge) => edge.sourceId !== lonely && edge.targetId !== lonely
      ),
    });
    expect(bots.some((bot) => bot.homePortId === lonely)).toBe(false);
  });
});

/**
 * Bytes of the pretty-printed save export (the form `SAVE_BUDGET_BYTES` measures) that a full fleet may
 * use: `MAX_FREIGHTERS` freighters on trips of the longest length, about 1 KB each.
 */
const FLEET_BUDGET_BYTES = 26_000;

describe('a map with far more Spaceports than the fleet can hold', () => {
  const GRID = gridUniverse(20, 15);
  const GRID_PORTS = Object.keys(GRID.universeNodes);
  const seedGrid = (originalSeed: string) => seedHackBots({ originalSeed, ...GRID });
  const FLEET = seedGrid('scale');

  it('seeds exactly the cap, never one freighter per Spaceport', () => {
    expect(GRID_PORTS).toHaveLength(300);
    expect(FLEET).toHaveLength(MAX_FREIGHTERS);
  });

  it('spreads the fleet over the map instead of crowding the first nodes', () => {
    const homes = FLEET.map((bot) => GRID_PORTS.indexOf(bot.homePortId));
    expect(new Set(homes).size).toBeGreaterThanOrEqual(MAX_FREIGHTERS / FREIGHTERS_PER_PORT);
    expect(Math.max(...homes) - Math.min(...homes)).toBeGreaterThan(GRID_PORTS.length / 2);
  });

  it('keeps the fleet in node order with unique ids and turn order', () => {
    const seqIds = FLEET.map((bot) => bot.seqId);
    expect(seqIds.every((id, index) => index === 0 || id > (seqIds[index - 1] ?? 0))).toBe(true);
    expect(new Set(FLEET.map((bot) => bot.id)).size).toBe(FLEET.length);
  });

  it('picks other ports for another seed and the same ports for the same seed', () => {
    const homesOf = (seed: string) => seedGrid(seed).map((bot) => bot.homePortId);
    expect(homesOf('scale')).toEqual(homesOf('scale'));
    expect(homesOf('another-scale')).not.toEqual(homesOf('scale'));
  });

  it('gives every freighter a real route over the grid lanes', () => {
    FLEET.forEach((bot) => {
      expect(bot.route[0]).toBe(bot.homePortId);
      expect(bot.route).toContain(bot.awayPortId);
    });
  });

  it('keeps every trip within the hop bound, so a freighter stays near home', () => {
    FLEET.forEach((bot) => {
      expect(bot.route.length).toBeLessThanOrEqual(2 * MAX_ROUTE_HOPS);
    });
  });

  it.each([
    ['300', gridUniverse(20, 15)],
    ['1,024', gridUniverse(32, 32)],
  ])('keeps the whole fleet of a %s-Spaceport map to a bounded save', (_ports, grid) => {
    const fleet = seedHackBots({ originalSeed: 'scale', ...grid });
    expect(fleet).toHaveLength(MAX_FREIGHTERS);
    expect(JSON.stringify(fleet, null, 2).length).toBeLessThan(FLEET_BUDGET_BYTES);
  });
});
