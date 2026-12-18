import { describe, expect, it, vi } from 'vitest';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { buildGameTabCallbacks } from './viewModels';

describe('buildGameTabCallbacks tutorial controls', () => {
  it('sends the Enable tutorial switch to the engine', () => {
    const dispatch = vi.fn<(action: GameAction) => void>();
    const callbacks = buildGameTabCallbacks(
      dispatch,
      () => '{}',
      () => false
    );
    callbacks.onTutorialEnabledChange?.(false);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SET_TUTORIAL_ENABLED',
      payload: { enabled: false },
    });
  });

  it('sends Reset tutorial to the engine', () => {
    const dispatch = vi.fn<(action: GameAction) => void>();
    const callbacks = buildGameTabCallbacks(
      dispatch,
      () => '{}',
      () => false
    );
    callbacks.onResetTutorial?.();
    expect(dispatch).toHaveBeenCalledWith({ type: 'RESET_TUTORIAL' });
  });
});
