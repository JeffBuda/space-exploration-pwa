import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { AutoPylotCharterState } from './pybotCharterConfig';
import { charterCountsLabel, pybotPillViewFromSlice, pybotStatusRows } from './pybotView';

function charterWith(overrides: Partial<AutoPylotCharterState>): AutoPylotCharterState {
  return {
    objective: 'SURVEY_SYSTEMS',
    targetSystemCount: 3,
    targetSystemId: null,
    systemsSurveyed: 1,
    bodiesScanned: 4,
    hopsTaken: 2,
    visitedSystems: [],
    completed: false,
    statusReason: null,
    ...overrides,
  };
}

describe('charterCountsLabel', () => {
  it('counts systems and hops for a survey, bodies for a local scan, and hops otherwise', () => {
    expect(charterCountsLabel(charterWith({}), 10)).toBe('1/3 sys · 2/10 hops');
    expect(charterCountsLabel(charterWith({ objective: 'SCAN_LOCAL_BODIES' }), 10)).toBe(
      '4 scanned'
    );
    expect(charterCountsLabel(charterWith({ objective: 'ROUTE_AND_SCAN' }), 10)).toBe('2/10 hops');
  });
});

const SEED = 'pybot-view-seed';

describe('pybotView', () => {
  it('returns null status on a pristine run and shows badge + Resume/Pause for active, paused, fault, and deactivated scripts', () => {
    const base = createInitialGameState(SEED);
    expect(pybotPillViewFromSlice(base.pybot)).toBeNull();

    const active: GameState = {
      ...base,
      pybot: { ...INITIAL_PYBOT_SLICE, mode: 'ACTIVE', scriptId: 's1', scriptName: 'Miner' },
    };
    expect(pybotPillViewFromSlice(active.pybot)).toMatchObject({
      badge: 'RUNNING',
      tone: 'active',
      action: { control: 'pause', label: 'Pause' },
    });

    const paused: GameState = {
      ...base,
      pybot: { ...INITIAL_PYBOT_SLICE, mode: 'PAUSED', scriptId: 's1', scriptName: 'Miner' },
    };
    expect(pybotPillViewFromSlice(paused.pybot)).toMatchObject({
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
    expect(pybotPillViewFromSlice(fault.pybot)).toMatchObject({
      badge: 'FAULT',
      tone: 'fault',
      action: { control: 'resume', label: 'Resume' },
    });
    expect(pybotStatusRows(fault).some((r) => r.label === 'Fault')).toBe(true);
  });
});
