import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameState } from '@/engine/gameStateMachine.types';
import { pybotPillView, pybotStatusRows } from './pybotView';

const SEED = 'pybot-view-seed';

describe('pybotView', () => {
  it('returns null pill on a pristine run and shows badge + Resume/Pause for active, paused, fault, and deactivated scripts', () => {
    const base = createInitialGameState(SEED);
    expect(pybotPillView(base)).toBeNull();

    const active: GameState = {
      ...base,
      pybot: { ...INITIAL_PYBOT_SLICE, mode: 'ACTIVE', scriptId: 's1', scriptName: 'Miner' },
    };
    expect(pybotPillView(active)).toMatchObject({
      badge: 'RUNNING',
      tone: 'active',
      action: { control: 'pause', label: 'Pause' },
    });

    const paused: GameState = {
      ...base,
      pybot: { ...INITIAL_PYBOT_SLICE, mode: 'PAUSED', scriptId: 's1', scriptName: 'Miner' },
    };
    expect(pybotPillView(paused)).toMatchObject({
      badge: 'PAUSED',
      tone: 'paused',
      action: { control: 'resume', label: 'Resume' },
    });

    const fault: GameState = {
      ...base,
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'FAULT',
        scriptId: 's1',
        scriptName: 'Miner',
        fault: { kind: 'ValueError', message: 'bad', line: 3, col: 1, stack: [], memoryKeys: [] },
      },
    };
    expect(pybotPillView(fault)).toMatchObject({
      badge: 'FAULT',
      tone: 'fault',
      action: { control: 'resume', label: 'Resume' },
    });
    expect(pybotStatusRows(fault).some((r) => r.label === 'Fault')).toBe(true);
  });
});
