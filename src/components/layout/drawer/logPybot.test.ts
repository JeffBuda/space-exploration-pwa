import { describe, expect, it } from 'vitest';
import { PYBOT_ACTION_BUILDERS } from './logPybot';
import type { LogNames, RawLogEntry } from './logTypes';

const NAMES: LogNames = {
  system: (id) => id,
  body: (id) => id,
  lane: (id) => id,
};

function entry(type: string, payload?: Record<string, unknown>): RawLogEntry {
  return {
    timestampMs: 1_000,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    action: { type, payload },
  };
}

describe('PYBOT_ACTION_BUILDERS', () => {
  it('describes lifecycle actions concisely', () => {
    expect(
      PYBOT_ACTION_BUILDERS.PYBOT_ACTIVATE(entry('PYBOT_ACTIVATE'), { scriptName: 'Miner' })
    ).toEqual({ category: 'autobot', message: 'PyBot activated: Miner' });
    expect(PYBOT_ACTION_BUILDERS.PYBOT_ACTIVATE(entry('PYBOT_ACTIVATE'), {})).toEqual({
      category: 'autobot',
      message: 'PyBot activated: script',
    });
    expect(
      PYBOT_ACTION_BUILDERS.PYBOT_PAUSE(entry('PYBOT_PAUSE'), { reason: 'Captain took control' })
    ).toEqual({ category: 'autobot', message: 'PyBot paused: Captain took control' });
    expect(PYBOT_ACTION_BUILDERS.PYBOT_PAUSE(entry('PYBOT_PAUSE'), {})).toEqual({
      category: 'autobot',
      message: 'PyBot paused',
    });
    expect(PYBOT_ACTION_BUILDERS.PYBOT_RESUME()).toEqual({
      category: 'autobot',
      message: 'PyBot resumed',
    });
    expect(PYBOT_ACTION_BUILDERS.PYBOT_DEACTIVATE()).toEqual({
      category: 'autobot',
      message: 'PyBot deactivated',
    });
    expect(PYBOT_ACTION_BUILDERS.PYBOT_RESET_MEMORY()).toEqual({
      category: 'autobot',
      message: 'PyBot memory reset',
    });
  });

  it('describes PYBOT_STEP faults, sent commands, and suppresses quiet no-ops', () => {
    expect(
      PYBOT_ACTION_BUILDERS.PYBOT_STEP(
        entry('PYBOT_STEP'),
        {
          commit: {
            scriptName: 'Scout',
            fault: { kind: 'ZeroDivisionError', line: 4, message: 'division by zero' },
          },
        },
        NAMES
      )
    ).toEqual({
      category: 'autobot',
      message: 'PyBot (Scout) faulted: ZeroDivisionError at line 4 — division by zero',
    });

    expect(
      PYBOT_ACTION_BUILDERS.PYBOT_STEP(
        entry('PYBOT_STEP'),
        {
          commit: { scriptName: 'Miner', fault: null },
          actions: [{ type: 'SCAN_SYSTEM' }, { type: 'SELECT_BODY' }],
        },
        NAMES
      )
    ).toEqual({
      category: 'autobot',
      message: 'PyBot (Miner) sent SCAN_SYSTEM, SELECT_BODY',
    });

    expect(
      PYBOT_ACTION_BUILDERS.PYBOT_STEP(
        entry('PYBOT_STEP'),
        { commit: { scriptName: '', fault: null }, actions: [] },
        NAMES
      )
    ).toBeNull();
  });
});
