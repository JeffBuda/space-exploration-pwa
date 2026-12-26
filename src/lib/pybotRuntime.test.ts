import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { clearPyBotVmLog, getPyBotVmLogSnapshot } from './pybotVmLog';
import {
  checkPyBotScript,
  formatPyBotCommand,
  runPyBotTrial,
  seedPyBotRng,
  toGameActions,
  toPyBotRunnerState,
  toPyBotSlice,
} from './pybotRuntime';

describe('pybotRuntime', () => {
  it('records the instruction trace of a Trial run in the PythonVM log', () => {
    clearPyBotVmLog();
    const trial = runPyBotTrial(
      createInitialGameState('pybot-trace-seed'),
      'def main():\n    total = 1 + 2\n    return None\n'
    );
    expect(trial.ok).toBe(true);
    const entry = getPyBotVmLogSnapshot().at(-1);
    expect(entry?.trace?.map((record) => record.kind)).toContain('BinOp');
    expect(entry?.trace?.at(-1)?.total).toBe(entry?.instructions);
  });

  it('caches identical checkPyBotScript calls and seeds MT19937 deterministically', () => {
    const first = checkPyBotScript('def main():\n    return None\n');
    const second = checkPyBotScript('def main():\n    return None\n');
    expect(first).toBe(second);
    expect(first.ok).toBe(true);

    const rngA = seedPyBotRng('seed-alpha');
    const rngB = seedPyBotRng('seed-alpha');
    expect(rngA.words).toHaveLength(624);
    expect(rngA).toEqual(rngB);
  });

  it('round-trips PyBotSlice <-> PyBotState including fault conversion and RNG fallback', () => {
    const slice = {
      ...INITIAL_PYBOT_SLICE,
      mode: 'FAULT' as const,
      rng: { words: [], index: 0 },
      fault: {
        kind: 'ZeroDivisionError',
        message: 'boom',
        line: 2,
        col: 4,
        stack: [],
        memoryKeys: [],
      },
    };
    const runner = toPyBotRunnerState(slice, 'seed-1');
    expect(runner.rng.words).toHaveLength(624);
    expect(runner.fault?.kind).toBe('ZeroDivisionError');
    const back = toPyBotSlice(runner);
    expect(back.mode).toBe('FAULT');
    expect(back.fault?.kind).toBe('ZeroDivisionError');

    const unknownFault = toPyBotRunnerState(
      { ...slice, fault: { ...slice.fault, kind: 'CustomWeirdError' } },
      'seed-1'
    );
    expect(unknownFault.fault?.kind).toBe('ValueError');
  });

  it('formats PyBot commands and narrows PlannedActions without unsafe casts', () => {
    expect(formatPyBotCommand('buy', ['Fe', 3])).toBe('buy("Fe", 3)');
    const actions = toGameActions([
      { type: 'UNDOCK_TO_ORBIT' },
      { type: 'DEBUG_SET_CREDITS', payload: { credits: 999 } },
    ]);
    expect(actions).toEqual([{ type: 'UNDOCK_TO_ORBIT' }]);
  });

  it('runs Trial runs across syntax errors, runtime faults, and valid commands', () => {
    const state = createInitialGameState('pybot-runtime-seed');

    const syntaxErr = runPyBotTrial(state, 'def main(:\n    pass\n');
    expect(syntaxErr.ok).toBe(false);
    expect(syntaxErr.diagnostics.length).toBeGreaterThan(0);

    const runtimeFault = runPyBotTrial(
      state,
      'def main():\n    print("before")\n    x = 1 // 0\n    return None\n'
    );
    expect(runtimeFault.ok).toBe(false);
    expect(runtimeFault.fault?.kind).toBe('ZeroDivisionError');
    expect(runtimeFault.consoleLines).toEqual(['before']);

    const valid = runPyBotTrial(
      state,
      'from pybot.v1 import enter_market\nfrom pybot.v1 import legal, memory\n\ndef main():\n    memory["seen"] = True\n    print("ready")\n    if "enter_market" in legal:\n        return enter_market()\n    return None\n'
    );
    expect(valid.ok).toBe(true);
    expect(valid.consoleLines).toEqual(['ready']);
    expect(valid.memoryKeys).toContain('seen');
  });
});
