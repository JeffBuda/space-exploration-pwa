import { describe, expect, it } from 'vitest';
import { parseHackBots } from './hackBotSave';
import { seededTestBot } from '@/test/hackBotFixtures';

describe('parseHackBots', () => {
  it.each([undefined, null, 'bots', 7, {}])('reads %j as no bots', (value) => {
    expect(parseHackBots(value)).toEqual([]);
  });

  it('keeps a well-formed bot, with or without an armed script override', () => {
    const plain = seededTestBot();
    const armed = seededTestBot({
      id: 'bot-2',
      armedScriptSource: 'def main():\n    return None',
    });
    expect(parseHackBots([plain, armed])).toEqual([plain, armed]);
  });

  it('keeps a faulted bot with its fault dump', () => {
    const faulted = seededTestBot({
      status: 'FAULT',
      lastFaultDump: { line: 3, trace: 'boom', memorySnapshot: {}, capturedAtMs: 1 },
    });
    expect(parseHackBots([faulted])).toEqual([faulted]);
  });

  it('drops only the damaged entries of a list', () => {
    const good = seededTestBot();
    const damaged: readonly unknown[] = [
      good,
      null,
      'junk',
      { ...good, id: 7 },
      { ...good, batchQty: 'many' },
      { ...good, batchQty: Number.NaN },
      { ...good, armedScriptSource: 5 },
      { ...good, status: 'DEAD' },
      { ...good, archetype: 'pirate' },
      { ...good, route: ['only-one'] },
      { ...good, route: ['a', 3] },
      { ...good, memory: [] },
      { ...good, lastFaultDump: 'x' },
    ];
    expect(parseHackBots(damaged)).toEqual([good]);
  });

  it('keeps a bot mid-flight and one carrying cargo, with its earnings and breach count', () => {
    const flying = seededTestBot({
      leg: { toNodeId: 'alpha-ring-port', arriveAtSeconds: 900 },
      cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
      earnedCredits: 125,
      breachAttempts: 2,
      turnsRun: 7,
    });
    expect(parseHackBots([flying])).toEqual([flying]);
  });

  it('drops a bot whose run state is damaged', () => {
    const good = seededTestBot();
    const damaged: readonly unknown[] = [
      { ...good, settlement: 'bank' },
      { ...good, settlement: undefined },
      { ...good, nodeId: 4 },
      { ...good, leg: { toNodeId: 3, arriveAtSeconds: 1 } },
      { ...good, leg: { toNodeId: 'x', arriveAtSeconds: Number.NaN } },
      { ...good, cargo: { symbol: 'ORE', qty: 0, costCredits: 1 } },
      { ...good, cargo: { symbol: 5, qty: 1, costCredits: 1 } },
      { ...good, cargo: 'full' },
      { ...good, nextTurnAtSeconds: Number.POSITIVE_INFINITY },
      { ...good, nextTurnAtSeconds: undefined },
      { ...good, turnsRun: 'many' },
      { ...good, earnedCredits: Number.NaN },
      { ...good, breachAttempts: 'twice' },
      { ...good, seqId: undefined },
    ];
    expect(parseHackBots(damaged)).toEqual([]);
  });

  it('drops a bot from the dev-branch shape that has a route clock and no run state', () => {
    const { nodeId: _nodeId, leg: _leg, cargo: _cargo, settlement: _s, ...rest } = seededTestBot();
    expect(parseHackBots([{ ...rest, phaseSeconds: 0 }])).toEqual([]);
  });
});
