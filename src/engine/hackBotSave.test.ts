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
      armedScriptSource: 'def on_tick(ctx, mem):\n    pass',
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
      { ...good, phaseSeconds: Number.POSITIVE_INFINITY },
      { ...good, memory: [] },
      { ...good, lastFaultDump: 'x' },
    ];
    expect(parseHackBots(damaged)).toEqual([good]);
  });
});
