import { describe, expect, it } from 'vitest';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import { buildTurnInput } from './hackBotContext';
import { armedScriptOf } from './hackBotExecutor';

const bot = seededTestBot();

/** `fleetWorld` that counts how often its lanes are read. */
function worldCountingLaneReads() {
  const reads = { count: 0 };
  const base = fleetWorld([bot]);
  const state = {
    ...base,
    get universeEdges() {
      reads.count += 1;
      return base.universeEdges;
    },
  };
  return { state, reads };
}

describe('buildTurnInput', () => {
  it('describes the freighter at its own port and hold', () => {
    const state = fleetWorld([bot]);
    const input = buildTurnInput(state, {
      ...bot,
      cargo: { symbol: 'ORE', qty: 4, costCredits: 40 },
    });
    expect(input).toMatchObject({
      botId: bot.id,
      nodeId: bot.nodeId,
      nodeName: 'Sol Earth Port',
      cargoSymbol: 'ORE',
      cargoQty: 4,
      turnIndex: 0,
    });
    expect(input.quotes).toEqual([{ symbol: 'ORE', bid: 9, ask: 10 }]);
    expect(input.lanes.map((lane) => lane.toNodeId)).toEqual(['alpha-ring-port']);
    expect(input.source).toBe(armedScriptOf(bot, state));
  });

  it('hands over the loop of a freighter on its generated script, and none once it is edited', () => {
    const state = fleetWorld([bot]);
    expect(buildTurnInput(state, bot).loop).toEqual({
      stops: bot.route,
      buyAt: bot.homePortId,
      sellAt: bot.awayPortId,
      symbol: bot.symbol,
      batchQty: bot.batchQty,
    });
    const edited = { ...bot, armedScriptSource: 'def main():\n    return None\n' };
    const input = buildTurnInput(state, edited);
    expect(input.loop).toBeUndefined();
    expect(input.source).toBe(edited.armedScriptSource);
  });

  it('reads the lanes of the map only when an evaluator asks for them', () => {
    const { state, reads } = worldCountingLaneReads();
    const input = buildTurnInput(state, bot);
    expect(reads.count).toBe(0);
    expect(input.lanes).toHaveLength(1);
    expect(reads.count).toBeGreaterThan(0);
  });

  it('stays a plain record that spreads with every field', () => {
    const input = buildTurnInput(fleetWorld([bot]), bot);
    expect(Object.keys({ ...input }).sort()).toEqual(
      [
        'botId',
        'capacity',
        'cargoQty',
        'cargoSymbol',
        'lanes',
        'loop',
        'memory',
        'nodeId',
        'nodeName',
        'quotes',
        'rngScope',
        'source',
        'turnIndex',
      ].sort()
    );
  });
});
