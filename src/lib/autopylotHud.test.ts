import { describe, expect, it } from 'vitest';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { PyBotMode, PyBotSlice } from '@/engine/gameStateMachine.types';
import { autopylotFollowsShip, autopylotHudView } from './autopylotHud';

const SURVEY_MEMORY = {
  charter: {
    objective: 'SURVEY_SYSTEMS',
    target_systems: 3,
    target_system_id: null,
    systems_surveyed: 1,
    bodies_scanned: 0,
    hops_taken: 1,
    visited_systems: ['sol'],
    completed: false,
    status_reason: 'In warp transit — awaiting arrival',
  },
  orders: { max_hops: 10 },
};

function slice(mode: PyBotMode, overrides: Partial<PyBotSlice> = {}): PyBotSlice {
  return {
    ...INITIAL_PYBOT_SLICE,
    mode,
    scriptId: 'autobot-survey-charter',
    scriptName: 'AutoBot Survey Charter',
    memory: SURVEY_MEMORY,
    ...overrides,
  };
}

describe('autopylotHudView', () => {
  it('is null when no run is active, so the row is not rendered', () => {
    expect(autopylotHudView(INITIAL_PYBOT_SLICE)).toBeNull();
    expect(autopylotHudView(slice('IDLE'))).toBeNull();
    expect(autopylotHudView(slice('ENDED'))).toBeNull();
  });

  it('shows a running charter with short progress, the current step and Pause only', () => {
    expect(autopylotHudView(slice('ACTIVE'))).toEqual({
      badge: 'RUNNING',
      tone: 'active',
      scriptName: 'AutoBot Survey Charter',
      progress: 'Survey 1/3 sys · 1/10 hops',
      step: 'In warp transit',
      canPause: true,
      canResume: false,
    });
  });

  it('shows a holding run as HOLDING, with the engine status as its step', () => {
    const view = autopylotHudView(
      slice('ACTIVE', {
        memory: { _status: 'Charging solar energy to maintain reserve', _holding: true },
      })
    );
    expect(view).toMatchObject({
      badge: 'HOLDING',
      tone: 'paused',
      progress: null,
      step: 'Charging solar energy to maintain reserve',
      canPause: true,
    });
  });

  it('offers Resume, and not Pause, while paused', () => {
    expect(autopylotHudView(slice('PAUSED'))).toMatchObject({
      badge: 'PAUSED',
      tone: 'paused',
      canPause: false,
      canResume: true,
    });
  });

  it('shows a finished charter as DONE with neither Pause nor Resume', () => {
    const view = autopylotHudView(
      slice('PAUSED', {
        memory: { ...SURVEY_MEMORY, charter: { ...SURVEY_MEMORY.charter, completed: true } },
      })
    );
    expect(view).toMatchObject({
      badge: 'DONE',
      tone: 'completed',
      canPause: false,
      canResume: false,
    });
  });

  it('names the faulted line as the step and offers Resume', () => {
    const view = autopylotHudView(
      slice('FAULT', {
        fault: {
          kind: 'ZeroDivisionError',
          line: 9,
          col: 4,
          message: 'division by zero',
          stack: [],
          memoryKeys: [],
        },
      })
    );
    expect(view).toMatchObject({
      badge: 'FAULT',
      tone: 'fault',
      step: 'ZeroDivisionError on line 9',
      canResume: true,
    });
  });

  it('falls back to a generic name and no progress for a script without a charter', () => {
    expect(autopylotHudView(slice('ACTIVE', { scriptName: '', memory: {} }))).toMatchObject({
      scriptName: 'AutoPylot',
      progress: null,
      step: null,
    });
  });
});

describe('autopylotFollowsShip', () => {
  it('follows the ship while flying or holding, and not otherwise', () => {
    expect(autopylotFollowsShip(autopylotHudView(slice('ACTIVE')))).toBe(true);
    expect(
      autopylotFollowsShip(autopylotHudView(slice('ACTIVE', { memory: { _holding: true } })))
    ).toBe(true);
    expect(autopylotFollowsShip(autopylotHudView(slice('PAUSED')))).toBe(false);
    expect(autopylotFollowsShip(null)).toBe(false);
  });
});
