import { describe, expect, it } from 'vitest';
import { generateUniverseFromSeed } from './universeGenerator';
import type { PortListings } from './portMarket.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { FREIGHTERS_PER_PORT, bestSpreadSymbol, loopOfPath, seedHackBots } from './hackBotSeeding';
import { routePeriodSeconds } from './hackBotRoute';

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

  it('finds nothing when the two ports share no element', () => {
    expect(
      bestSpreadSymbol({ home: {}, away: { TIN: { bid: 9, ask: 10 } } }, 'home', 'away')
    ).toBeNull();
  });
});

describe('seedHackBots', () => {
  it('seeds two freighters per Spaceport', () => {
    const bots = seedHackBots({
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
      universeEdges: UNIVERSE.universeEdges,
    });
    expect(PORT_IDS.length).toBeGreaterThan(1);
    expect(bots).toHaveLength(PORT_IDS.length * FREIGHTERS_PER_PORT);
    expect(bots.filter((bot) => bot.homePortId === PORT_IDS[0])).toHaveLength(FREIGHTERS_PER_PORT);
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
    const bots = seedHackBots({
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
      universeEdges: UNIVERSE.universeEdges,
    });
    bots.forEach((bot) => {
      expect(bot.route[0]).toBe(bot.homePortId);
      expect(bot.route).toContain(bot.awayPortId);
      bot.route.forEach((nodeId, index) => {
        const next = bot.route[(index + 1) % bot.route.length] ?? nodeId;
        expect(hasLane(UNIVERSE.universeEdges, nodeId, next)).toBe(true);
      });
      expect(bot.phaseSeconds).toBeGreaterThanOrEqual(0);
      expect(bot.phaseSeconds).toBeLessThan(routePeriodSeconds(bot.route, UNIVERSE.universeEdges));
    });
  });

  it('gives each freighter an armed arbitrage script for its own ports and account', () => {
    const bot = seedHackBots({
      originalSeed: UNIVERSE.originalSeed,
      universeNodes: UNIVERSE.universeNodes,
      universeEdges: UNIVERSE.universeEdges,
    })[0];
    expect(bot).toBeDefined();
    if (bot === undefined) return;
    expect(bot.armedScriptSource).toContain(`HOME_PORT = ${JSON.stringify(bot.homePortId)}`);
    expect(bot.armedScriptSource).toContain(`AWAY_PORT = ${JSON.stringify(bot.awayPortId)}`);
    expect(bot.armedScriptSource).toContain(
      `SETTLEMENT_ACCT = ${JSON.stringify(bot.dummyAccountLabel)}`
    );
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
