/**
 * What a freighter's script may see: its own port's quotes, the lanes out of that port and its own
 * hold, never the player's credits, other ports or the map. This is also where prices are read, so it
 * is the one place a later market-impact rule (stock and price moving with bot trades) would plug in.
 */
import { lookup } from '@/lib/records';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';
import { HACK_BOT_CAPACITY } from './hackBotConstants';
import { armedScriptOf } from './hackBotExecutor';
import type { HackBotLane, HackBotQuote, HackBotTurnInput } from './hackBotTurn.types';
import { entityTurnRngScope } from './npcEngine';
import type { PortQuote } from './portMarket.types';
import { getEdgeTravelMetrics } from './starMapDiscovery';

/** The quote `symbol` has at `nodeId`, or `undefined` when the port does not trade it. Quote-only: bots never move prices. */
export function quoteAt(state: GameState, nodeId: string, symbol: string): PortQuote | undefined {
  return lookup(lookup(state.portMarkets, nodeId) ?? {}, symbol);
}

function quotesAt(state: GameState, nodeId: string): readonly HackBotQuote[] {
  return Object.entries(lookup(state.portMarkets, nodeId) ?? {}).map(([symbol, quote]) => ({
    symbol,
    bid: quote.bid,
    ask: quote.ask,
  }));
}

/** Every lane out of `nodeId`, in map order. */
export function lanesFrom(state: GameState, nodeId: string): readonly HackBotLane[] {
  return state.universeEdges.flatMap((edge): HackBotLane[] => {
    const toNodeId =
      edge.sourceId === nodeId ? edge.targetId : edge.targetId === nodeId ? edge.sourceId : null;
    if (toNodeId === null) return [];
    return [
      {
        toNodeId,
        toName: lookup(state.universeNodes, toNodeId)?.name ?? toNodeId,
        distanceLY: edge.distanceLY,
        travelSeconds: getEdgeTravelMetrics(edge.distanceLY).durationSeconds,
      },
    ];
  });
}

/** The input of one script run for a docked freighter. */
export function buildTurnInput(state: GameState, bot: HackBotRecord): HackBotTurnInput {
  return {
    botId: bot.id,
    nodeId: bot.nodeId,
    nodeName: lookup(state.universeNodes, bot.nodeId)?.name ?? bot.nodeId,
    cargoSymbol: bot.cargo?.symbol ?? null,
    cargoQty: bot.cargo?.qty ?? 0,
    capacity: HACK_BOT_CAPACITY,
    quotes: quotesAt(state, bot.nodeId),
    lanes: lanesFrom(state, bot.nodeId),
    source: armedScriptOf(bot, state),
    memory: bot.memory,
    rngScope: entityTurnRngScope(state.originalSeed, bot.id, bot.turnsRun),
    turnIndex: bot.turnsRun,
  };
}
