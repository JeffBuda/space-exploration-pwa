import { describe, expect, it } from 'vitest';
import { TEST_BOT_PARAMS, TEST_WORLD, testEdge, testNode } from '@/test/hackBotFixtures';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import {
  createSeededHackBot,
  defaultScriptOf,
  disabledHackBotScript,
  formatFlightTime,
} from './hackBotTemplates';
import { getEdgeTravelMetrics } from './starMapDiscovery';

describe('formatFlightTime', () => {
  it('writes hours and zero-padded minutes, rounding to the minute', () => {
    expect(formatFlightTime(0)).toBe('0h 00m');
    expect(formatFlightTime(125 * 60)).toBe('2h 05m');
    expect(formatFlightTime(59 * 60 + 40)).toBe('1h 00m');
    expect(formatFlightTime(30 * 3600)).toBe('30h 00m');
  });
});

describe('defaultScriptOf', () => {
  const script = defaultScriptOf(TEST_BOT_PARAMS, TEST_WORLD);

  it('is deterministic: the same bot and world give a byte-identical script', () => {
    expect(defaultScriptOf({ ...TEST_BOT_PARAMS }, TEST_WORLD)).toBe(script);
  });

  it('imports the freighter surface and nothing else', () => {
    expect(script).toContain('from pybot.v1.freighter import log, notes, route, trade');
    expect(script).not.toContain('pybot.v1.probe');
  });

  it('declares the stops, the good, the batch and the two trade ports', () => {
    expect(script).toContain('BUY_AT = "sol-earth-port"');
    expect(script).toContain('SELL_AT = "alpha-ring-port"');
    expect(script).toContain('GOOD = "ORE"');
    expect(script).toContain('BATCH = 5');
    expect(script).toContain('"sol-earth-port",  # Sol Earth Port');
    expect(script).toContain('"alpha-ring-port",  # Alpha Ring Port');
  });

  it('documents every hop of the lap with names, distance and flight time', () => {
    const seconds = getEdgeTravelMetrics(4.3).durationSeconds;
    const flight = formatFlightTime(seconds);
    expect(script).toContain(`#   hop 1: Sol Earth Port -> Alpha Ring Port   4.3 ly   ${flight}`);
    expect(script).toContain(`#   hop 2: Alpha Ring Port -> Sol Earth Port   4.3 ly   ${flight}`);
    expect(script).toContain(`2 hops per lap, ${formatFlightTime(2 * seconds)} of flight per lap`);
  });

  it('decides movement itself: it departs and keeps its loop position in notes', () => {
    expect(script).toContain('def main():');
    expect(script).toContain('route.depart(target)');
    expect(script).toContain('trade.buy(GOOD, BATCH)');
    expect(script).toContain('trade.sell_all(GOOD)');
    expect(script).toContain('notes.read("stop", 0)');
  });

  it('names a port by its id when the world does not know it, and a missing lane as a zero hop', () => {
    const lonely = defaultScriptOf(TEST_BOT_PARAMS, { universeNodes: {}, universeEdges: [] });
    expect(lonely).toContain('#   hop 1: sol-earth-port -> alpha-ring-port   0.0 ly   0h 00m');
  });

  it('writes one hop per leg of a longer route, using each lane it flies', () => {
    const route = ['a', 'b', 'c', 'b'];
    const world = {
      universeNodes: {
        a: testNode('a', 'Aster'),
        b: testNode('b', 'Borealis'),
        c: testNode('c', 'Cygnus'),
      },
      universeEdges: [testEdge('a', 'b', 1), testEdge('b', 'c', 2)],
    };
    const text = defaultScriptOf(
      { ...TEST_BOT_PARAMS, route, homePortId: 'a', awayPortId: 'c' },
      world
    );
    expect(text.match(/^# {3}hop \d+:/gm)).toHaveLength(4);
    expect(text).toContain('#   hop 3: Cygnus -> Borealis   2.0 ly');
  });

  it('never says NPC in text the player reads', () => {
    expectNoNpcWord(script);
    expectNoNpcWord(disabledHackBotScript());
  });
});

describe('disabledHackBotScript', () => {
  it('does nothing on every run', () => {
    expect(disabledHackBotScript()).toContain('def main():\n    return None');
  });
});

describe('createSeededHackBot', () => {
  it('starts active, unhacked, in its own account, docked at home with empty memory', () => {
    const bot = createSeededHackBot(TEST_BOT_PARAMS);
    expect(bot).toMatchObject({
      hijacked: false,
      status: 'ACTIVE',
      settlement: 'dummy',
      memory: {},
      nodeId: 'sol-earth-port',
      leg: null,
      cargo: null,
      turnsRun: 0,
    });
    expect(bot.lastFaultDump).toBeUndefined();
    expect(bot.armedScriptSource).toBeUndefined();
  });

  it('copies identity, route and first turn from the params', () => {
    expect(createSeededHackBot({ ...TEST_BOT_PARAMS, firstTurnAtSeconds: 77 })).toMatchObject({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol-earth-port', 'alpha-ring-port'],
      nextTurnAtSeconds: 77,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    });
  });
});
