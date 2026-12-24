import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buildTurnInput } from '@/engine/hackBotContext';
import type { HackBotTurnInput } from '@/engine/hackBotTurn.types';
import {
  buildFreighterHostContext,
  createPyBotFreighterTurnEvaluator,
} from './pybotFreighterRunner';

const evaluate = createPyBotFreighterTurnEvaluator();

function input(source: string, overrides: Partial<HackBotTurnInput> = {}): HackBotTurnInput {
  return {
    botId: 'bot-1',
    nodeId: 'aster',
    nodeName: 'Aster',
    cargoSymbol: 'Fe',
    cargoQty: 4,
    capacity: 40,
    quotes: [{ symbol: 'Fe', bid: 9, ask: 10 }],
    lanes: [{ toNodeId: 'borealis', toName: 'Borealis', distanceLY: 2, travelSeconds: 120 }],
    source,
    memory: { seen: 1 },
    rngScope: 'runner:bot-1:turn:0',
    turnIndex: 0,
    ...overrides,
  };
}

describe('buildFreighterHostContext', () => {
  it('holds the freighter’s own port, lanes and hold and nothing else', () => {
    const ctx = buildFreighterHostContext(input(''));
    expect(Object.keys(ctx).sort()).toEqual([
      'botId',
      'capacity',
      'cargoQty',
      'cargoSymbol',
      'lanes',
      'nodeId',
      'nodeName',
      'quotes',
    ]);
  });

  it('shows a real freighter only the market of the port it is docked at', () => {
    const state = createInitialGameState('runner-fog');
    const bot = state.hackBots?.[0];
    expect(bot).toBeDefined();
    if (bot === undefined) return;
    const ctx = buildFreighterHostContext(buildTurnInput(state, bot));
    const here = Object.keys(state.portMarkets[bot.nodeId] ?? {}).sort();
    expect(ctx.quotes.map((quote) => quote.symbol).sort()).toEqual(here);
    const others = Object.keys(state.portMarkets).filter((id) => id !== bot.nodeId);
    expect(others.length).toBeGreaterThan(0);
    const seen = JSON.stringify(ctx);
    others.forEach((id) => {
      const lane = ctx.lanes.some((candidate) => candidate.toNodeId === id);
      if (!lane) expect(seen).not.toContain(JSON.stringify(id));
    });
  });
});

describe('createPyBotFreighterTurnEvaluator', () => {
  it('turns what main() returns into a command and keeps the memory it wrote', () => {
    const source = [
      'from pybot.v1.freighter import notes, trade',
      'def main():',
      '    notes.write("runs", notes.read("runs", 0) + 1)',
      '    return trade.sell_all("Fe")',
    ].join('\n');
    const result = evaluate(input(source, { memory: { runs: 2 } }));
    expect(result.fault).toBeNull();
    expect(result.command).toEqual({ kind: 'sell', symbol: 'Fe', qty: 4 });
    expect(result.memory).toEqual({ runs: 3 });
  });

  it('answers a script that returns nothing with no command', () => {
    const result = evaluate(input('def main():\n    return None\n'));
    expect(result).toMatchObject({ command: null, fault: null });
  });

  it('faults, keeping the old memory, when the script raises an error', () => {
    const source = [
      'from pybot.v1.freighter import notes',
      'def main():',
      '    notes.write("half", 1)',
      '    return missing',
    ].join('\n');
    const result = evaluate(input(source, { memory: { keep: true } }));
    expect(result.command).toBeNull();
    expect(result.fault?.line).toBeGreaterThan(0);
    expect(result.memory).toEqual({ keep: true });
  });

  it('faults a script that never ends instead of hanging the game', () => {
    const result = evaluate(input('def main():\n    while True:\n        pass\n'));
    expect(result.fault).not.toBeNull();
    expect(result.command).toBeNull();
  });

  it('faults a script that has no main()', () => {
    expect(evaluate(input('x = 1\n')).fault).not.toBeNull();
  });

  it('gives the same answer for the same input', () => {
    const source =
      'from pybot.v1.freighter import route\ndef main():\n    return route.depart("borealis")\n';
    expect(evaluate(input(source))).toEqual(evaluate(input(source)));
  });
});

describe('the evaluator’s reuse of earlier answers', () => {
  const waits = 'def main():\n    return None\n';

  it('answers the same situation again without running the script again', () => {
    const run = createPyBotFreighterTurnEvaluator();
    const first = run(input(waits));
    expect(run(input(waits, { turnIndex: 9, rngScope: 'runner:bot-1:turn:9' }))).toBe(first);
  });

  it('runs again when anything the script can see differs', () => {
    const run = createPyBotFreighterTurnEvaluator();
    const first = run(input(waits));
    expect(run(input(waits, { memory: { seen: 2 } }))).not.toBe(first);
    expect(run(input(waits, { cargoQty: 5 }))).not.toBe(first);
    expect(run(input(waits, { nodeId: 'borealis' }))).not.toBe(first);
    expect(run(input(waits, { botId: 'bot-2' }))).not.toBe(first);
    expect(run(input(waits, { quotes: [{ symbol: 'Fe', bid: 8, ask: 10 }] }))).not.toBe(first);
    expect(run(input('def main():\n    return 1\n'))).not.toBe(first);
  });

  it('never reuses a run of a script that reads the random stream', () => {
    const run = createPyBotFreighterTurnEvaluator();
    const source = 'import random\n\ndef main():\n    return None\n';
    expect(run(input(source))).not.toBe(run(input(source)));
  });

  it('forgets the oldest answer once it holds its limit, and still answers correctly', () => {
    const run = createPyBotFreighterTurnEvaluator(2);
    const first = run(input(waits, { memory: { n: 1 } }));
    run(input(waits, { memory: { n: 2 } }));
    run(input(waits, { memory: { n: 3 } }));
    const again = run(input(waits, { memory: { n: 1 } }));
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });
});
