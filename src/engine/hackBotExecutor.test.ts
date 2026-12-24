import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { seededTestBot, TEST_WORLD } from '@/test/hackBotFixtures';
import {
  applyHackBotFault,
  armedScriptOf,
  armHackBotScript,
  armRefusal,
  commitRestoredDefault,
} from './hackBotExecutor';
import { defaultScriptOf, disabledHackBotScript } from './hackBotTemplates';

const CUSTOM = 'def main():\n    return None\n';

describe('armedScriptOf', () => {
  it('is the generated default until the player overrides it', () => {
    const bot = seededTestBot({ hijacked: true });
    expect(armedScriptOf(bot, TEST_WORLD)).toBe(defaultScriptOf(bot, TEST_WORLD));
    expect(armedScriptOf({ ...bot, armedScriptSource: CUSTOM }, TEST_WORLD)).toBe(CUSTOM);
  });
});

describe('armRefusal', () => {
  it('refuses an empty script and an oversized one, and judges nothing else', () => {
    expect(armRefusal('   ')).toBe('The script is empty.');
    expect(armRefusal(`# ${'x'.repeat(33 * 1024)}`)).toBe('The script is too long.');
    expect(armRefusal('this is not even python')).toBeNull();
  });
});

describe('armHackBotScript', () => {
  it('stores a script that differs from the default, and nothing for the default itself', () => {
    const bot = seededTestBot({ hijacked: true });
    const armed = armHackBotScript(bot, CUSTOM, TEST_WORLD, 10);
    expect(armed.armedScriptSource).toBe(CUSTOM);
    const back = armHackBotScript(armed, defaultScriptOf(bot, TEST_WORLD), TEST_WORLD, 10);
    expect(back.armedScriptSource).toBeUndefined();
  });

  it('frees a faulted bot and lets it run at once, without touching its memory or hold', () => {
    const faulted = applyHackBotFault(
      seededTestBot({
        hijacked: true,
        memory: { stop: 1 },
        nextTurnAtSeconds: 500,
        cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
      }),
      { line: 3, trace: 'boom', memorySnapshot: {}, capturedAtMs: 0 }
    );
    expect(faulted.status).toBe('FAULT');
    const armed = armHackBotScript(deepFreeze(faulted), CUSTOM, TEST_WORLD, 40);
    expect(armed.status).toBe('ACTIVE');
    expect(armed.lastFaultDump).toBeUndefined();
    expect(armed.nextTurnAtSeconds).toBe(40);
    expect(armed.memory).toEqual({ stop: 1 });
    expect(armed.cargo).toEqual(faulted.cargo);
  });

  it('keeps a paused bot paused, and a bot on a lane keeps its arrival', () => {
    const leg = { toNodeId: 'alpha-ring-port', arriveAtSeconds: 900 };
    const armed = armHackBotScript(
      seededTestBot({ hijacked: true, status: 'IDLE', leg, nextTurnAtSeconds: 1000 }),
      CUSTOM,
      TEST_WORLD,
      40
    );
    expect(armed.status).toBe('IDLE');
    expect(armed.leg).toEqual(leg);
    expect(armed.nextTurnAtSeconds).toBe(1000);
  });
});

describe('commitRestoredDefault', () => {
  it('re-arms the generated default, clears memory and the fault, and runs at once', () => {
    const bot = seededTestBot({
      hijacked: true,
      armedScriptSource: CUSTOM,
      memory: { stop: 1 },
      status: 'FAULT',
      nextTurnAtSeconds: 900,
    });
    const restored = commitRestoredDefault(bot, TEST_WORLD, 60);
    expect(restored.armedScriptSource).toBeUndefined();
    expect(restored.memory).toEqual({});
    expect(restored.status).toBe('ACTIVE');
    expect(restored.nextTurnAtSeconds).toBe(60);
    expect(restored.hijacked).toBe(true);
  });
});

describe('applyHackBotFault', () => {
  it('marks only that bot and keeps its node', () => {
    const bot = seededTestBot({ hijacked: true });
    const dump = { line: 9, trace: 'oops', memorySnapshot: {}, capturedAtMs: 1 };
    const faulted = applyHackBotFault(bot, dump);
    expect(faulted).toMatchObject({ status: 'FAULT', nodeId: bot.nodeId, lastFaultDump: dump });
  });

  it('writes a cleared script that waits', () => {
    expect(disabledHackBotScript()).toContain('return None');
  });
});
