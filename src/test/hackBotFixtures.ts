import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord, LocatedHackBot } from '@/engine/hackBot.types';
import { armedScriptOf } from '@/engine/hackBotExecutor';
import { createSeededHackBot, defaultScriptOf, type ScriptWorld } from '@/engine/hackBotTemplates';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';

export const TEST_BOT_PARAMS = {
  id: 'bot-1',
  name: 'Freighter Bot',
  archetype: 'arbitrage',
  seqId: 1,
  route: ['sol-earth-port', 'alpha-ring-port'],
  firstTurnAtSeconds: 0,
  homePortId: 'sol-earth-port',
  awayPortId: 'alpha-ring-port',
  symbol: 'ORE',
  dummyAccountLabel: 'ACCT-ABC-904',
  batchQty: 5,
} as const;

/** A star node with defaults; `hasSpaceport` is true because freighters only trade at ports. */
export function testNode(id: string, name: string, x = 0, y = 0): StarNode {
  return {
    id,
    name,
    x,
    y,
    isDiscovered: true,
    hasSpaceport: true,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 1,
    resourceHints: [],
  };
}

export function testEdge(sourceId: string, targetId: string, distanceLY: number): RouteEdge {
  return { id: `${sourceId}~${targetId}`, sourceId, targetId, distanceLY, hasPirates: false };
}

/** The two ports of `TEST_BOT_PARAMS`, joined by one lane. */
export const TEST_WORLD: ScriptWorld = {
  universeNodes: {
    'sol-earth-port': testNode('sol-earth-port', 'Sol Earth Port'),
    'alpha-ring-port': testNode('alpha-ring-port', 'Alpha Ring Port', 4.3, 0),
  },
  universeEdges: [testEdge('sol-earth-port', 'alpha-ring-port', 4.3)],
};

/** A stored freighter on the default test route, with any field overridden. */
export function seededTestBot(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return { ...createSeededHackBot(TEST_BOT_PARAMS), ...overrides };
}

/** A hacked freighter docked at its home port, as the Comms panels receive it. */
export function locatedTestBot(overrides: Partial<LocatedHackBot> = {}): LocatedHackBot {
  const bot = seededTestBot({ hijacked: true });
  return {
    ...bot,
    locationNodeId: TEST_BOT_PARAMS.homePortId,
    defaultScriptSource: defaultScriptOf(bot, TEST_WORLD),
    armedScriptSource: armedScriptOf(bot, TEST_WORLD),
    ...overrides,
  };
}

/** `state` with its universe replaced by `TEST_WORLD` and the given freighters, for engine tests. */
export function withTestWorld(state: GameState, bots: readonly HackBotRecord[]): GameState {
  return {
    ...state,
    universeNodes: TEST_WORLD.universeNodes,
    universeEdges: TEST_WORLD.universeEdges,
    portMarkets: {
      'sol-earth-port': { ORE: { bid: 9, ask: 10 } },
      'alpha-ring-port': { ORE: { bid: 15, ask: 16 } },
    },
    hackBots: bots,
  };
}

/**
 * A running game on the test world with the given freighters: the player at the hub with 10,000
 * credits, an empty ledger and the clock at zero, with any field overridden.
 */
export function fleetWorld(
  bots: readonly HackBotRecord[],
  overrides: Partial<GameState> = {}
): GameState {
  return {
    ...withTestWorld(createInitialGameState('fleet-world'), bots),
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 10_000,
    elapsedSeconds: 0,
    financialLedger: [],
    ...overrides,
  };
}
