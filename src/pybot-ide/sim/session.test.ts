import { describe, expect, it } from 'vitest';
import { createIdlePyBot } from '@/pybot/runner';
import {
  buildFaultDump,
  createSeedGameState,
  DEFAULT_SEED,
  MAX_DUMP_BYTES,
  runTrial,
  scriptViewSnapshot,
  stepSession,
} from './session';

const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

describe('PyBotIDE simulation session', () => {
  it('builds deterministic full GameState from the same seed and differs across seeds', () => {
    const a = createSeedGameState(DEFAULT_SEED);
    const b = createSeedGameState(DEFAULT_SEED);
    const c = createSeedGameState('9999');
    expect(a.originalSeed).toBe(b.originalSeed);
    expect(a.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(a.currentLocationId).toBe('sol');
    expect(Object.keys(a.universeNodes).length).toBeGreaterThan(1);
    expect(Object.keys(a.universeNodes)).toEqual(Object.keys(b.universeNodes));
    expect(Object.keys(a.portMarkets).length).toBeGreaterThan(0);
    expect(a.originalSeed).not.toBe(c.originalSeed);
  });

  it('keeps hidden unrevealed universe nodes out of scriptViewSnapshot', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const revealed = new Set(state.revealedNodeIds);
    const hiddenNodes = Object.keys(state.universeNodes).filter((id) => !revealed.has(id));
    expect(hiddenNodes.length).toBeGreaterThan(0);

    const viewJson = JSON.stringify(scriptViewSnapshot(state, createIdlePyBot(0)));
    for (const hiddenId of hiddenNodes) {
      expect(viewJson).not.toContain(`"${hiddenId}"`);
    }
    expect(viewJson).toContain('"ship"');
    expect(viewJson).toContain('"legal"');
  });

  it('Trial run reports check errors without executing', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const outcome = runTrial('def main(:\n', state, createIdlePyBot(0));
    expect(outcome.status).toBe('check-error');
    if (outcome.status === 'check-error') {
      expect(outcome.diagnostics.length).toBeGreaterThan(0);
    }
  });

  it('Trial run computes planned actions and memory preview without mutating GameState', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const beforeSnapshot = JSON.stringify({
      phase: state.gamePhase,
      elapsed: state.elapsedSeconds,
      credits: state.credits,
    });
    const source = [
      'from pybot.v1 import enter_market',
      'from pybot.v1 import memory, ship',
      'def main():',
      '    memory["seen"] = ship.energy',
      '    print("hello trial")',
      '    return enter_market()',
      '',
    ].join('\n');
    const outcome = runTrial(source, state, createIdlePyBot(0));
    expect(outcome.status).toBe('ok');
    if (outcome.status === 'ok') {
      expect(outcome.commandText).toBe('enter_market()');
      expect(outcome.plannedActions.length).toBeGreaterThan(0);
      expect(outcome.memoryAfter).toEqual({ seen: state.currentEnergy });
      expect(outcome.consoleLines).toEqual(['hello trial']);
      expect(outcome.usage.instructions).toBeGreaterThan(0);
    }
    expect(
      JSON.stringify({
        phase: state.gamePhase,
        elapsed: state.elapsedSeconds,
        credits: state.credits,
      })
    ).toBe(beforeSnapshot);
  });

  it('Trial run and Step hand back an instruction trace that ends at the instructions spent', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const source = 'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n';
    const trial = runTrial(source, state, createIdlePyBot(0));
    if (trial.status === 'check-error') throw new Error('the sample script must pass Check');
    expect(trial.trace.length).toBeGreaterThan(0);
    expect(trial.trace.at(-1)?.total).toBe(trial.usage.instructions);

    const stepped = stepSession(source, state, createIdlePyBot(0), []);
    expect(stepped.trace.length).toBeGreaterThan(0);
    expect(stepped.trace.at(-1)?.total).toBe(stepped.usage?.instructions);
  });

  it('a Step that fails Check has no trace', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    expect(stepSession('def main(:\n', state, createIdlePyBot(0), []).trace).toEqual([]);
  });

  it('Step executes a valid command, advances runner state, and records command history', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const source =
      'from pybot.v1 import enter_market\nfrom pybot.v1 import memory\ndef main():\n    memory["step"] = 1\n    return enter_market()\n';
    const first = stepSession(source, state, createIdlePyBot(0), []);
    expect(first.status).toBe('ok');
    expect(first.commandText).toBe('enter_market()');
    expect(first.pybot.counters.runs).toBe(1);
    expect(first.pybot.memory).toEqual({ step: 1 });
    expect(first.lastCommands).toEqual(['enter_market()']);
  });

  it('Step catches rejected command as fault, rolls back memory, and builds a bounded fault dump', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const startBot = { ...createIdlePyBot(0), memory: { keep: 7 } };
    const source =
      'from pybot.v1 import warp\nfrom pybot.v1 import memory\ndef main():\n    memory["dirty"] = 9\n    return warp()\n';
    const result = stepSession(source, state, startBot, ['prior()']);
    expect(result.status).toBe('fault');
    expect(result.pybot.mode).toBe('FAULT');
    expect(result.pybot.memory).toEqual({ keep: 7 });
    expect(result.fault?.kind).toBe('CommandRejected');
    if (result.fault !== null) {
      const dumpText = buildFaultDump({
        source,
        fault: result.fault,
        memory: result.pybot.memory,
        lastCommands: Array.from({ length: 30 }, (_, i) => `cmd_${i}()`),
        seed: state.originalSeed,
        phase: state.gamePhase,
      });
      expect(utf8Bytes(dumpText)).toBeLessThanOrEqual(MAX_DUMP_BYTES);
      const parsed: unknown = JSON.parse(dumpText);
      expect(parsed).toMatchObject({
        source,
        seed: state.originalSeed,
        phase: state.gamePhase,
        memory: { keep: 7 },
      });
    }
  });

  it('buildFaultDump always stays within 128 KB even with huge memory or source', () => {
    const hugeMemory = { blob: 'x'.repeat(200_000) };
    const hugeSource = `def main():\n    return None\n# ${'a'.repeat(180_000)}\n`;
    const dump = buildFaultDump({
      source: hugeSource,
      fault: {
        kind: 'ValueError',
        message: 'boom',
        line: 1,
        col: 1,
        stack: [{ name: 'main', line: 1, col: 1 }],
        memoryKeys: [{ key: 'blob', bytes: 200_002 }],
      },
      memory: hugeMemory,
      lastCommands: ['warp()'],
      seed: '1234',
      phase: 'SPACEPORT_WELCOME',
    });
    expect(utf8Bytes(dump)).toBeLessThanOrEqual(MAX_DUMP_BYTES);
    expect(dump).toContain('"truncated": true');
  });
});
