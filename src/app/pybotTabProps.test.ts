import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { buildPyBotTabProps } from './pybotTabProps';

const state = createInitialGameState('pybot-tab-props-test');

describe('buildPyBotTabProps', () => {
  it('maps each PyBot control onto its engine action', () => {
    const dispatch = vi.fn<(action: GameAction) => void>();
    const props = buildPyBotTabProps(state, dispatch);

    expect(props.state).toBe(state);
    props.onActivate({
      id: 'starter',
      name: 'Starter',
      source: 'def main(): pass',
      languageVersion: 1,
    });
    props.onPatchMemory({ visits: 2 });
    props.onDeactivate();
    props.onPause();
    props.onResume();
    props.onResetMemory();

    const types = dispatch.mock.calls.map(([action]) => action.type);
    expect(types).toEqual([
      'PYBOT_ACTIVATE',
      'PYBOT_PATCH_MEMORY',
      'PYBOT_DEACTIVATE',
      'PYBOT_PAUSE',
      'PYBOT_RESUME',
      'PYBOT_RESET_MEMORY',
    ]);
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      type: 'PYBOT_ACTIVATE',
      payload: { scriptId: 'starter', scriptName: 'Starter', languageVersion: 1 },
    });
    expect(dispatch.mock.calls[1]?.[0]).toEqual({
      type: 'PYBOT_PATCH_MEMORY',
      payload: { patch: { visits: 2 } },
    });
  });

  it('does nothing when no dispatch is wired', () => {
    const props = buildPyBotTabProps(state);
    expect(() => {
      props.onActivate({ id: 'a', name: 'A', source: '', languageVersion: 1 });
      props.onPatchMemory({});
      props.onDeactivate();
      props.onPause();
      props.onResume();
      props.onResetMemory();
    }).not.toThrow();
  });
});
