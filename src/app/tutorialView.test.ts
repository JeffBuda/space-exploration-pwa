import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { minigameTutorial, minigameTutorialId, screenTutorial } from './tutorialView';

const withTutorial = (enabled: boolean, dismissedScreenIds: string[] = []): GameState => ({
  ...createInitialGameState('tutorial-view-seed'),
  tutorial: { enabled, dismissedScreenIds },
});

describe('screenTutorial', () => {
  it('reads the tutorial off the state and dispatches the screen mark', () => {
    const dispatch = vi.fn();
    const tutorial = screenTutorial(withTutorial(true, ['install-gate']), dispatch, true);
    expect(tutorial).toMatchObject({
      enabled: true,
      ready: true,
      understoodIds: ['install-gate'],
    });
    tutorial.onUnderstoodChange('star-system-hub', true);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
      payload: { screenId: 'star-system-hub', understood: true },
    });
  });

  it('tolerates a missing dispatcher', () => {
    const tutorial = screenTutorial(withTutorial(true), undefined, false);
    expect(() => tutorial.onUnderstoodChange('star-system-hub', true)).not.toThrow();
  });
});

describe('minigameTutorial', () => {
  it('is absent when tutorial mode is off', () => {
    expect(minigameTutorial(withTutorial(false), vi.fn(), 'SIGNAL_JAMMER')).toBeUndefined();
  });

  it('keys the briefing by its game and reports whether it is understood', () => {
    const dispatch = vi.fn();
    const state = withTutorial(true, [minigameTutorialId('SIGNAL_JAMMER')]);
    const tutorial = minigameTutorial(state, dispatch, 'SIGNAL_JAMMER');
    expect(tutorial?.understood).toBe(true);
    tutorial?.onUnderstoodChange(false);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
      payload: { screenId: 'minigame:SIGNAL_JAMMER', understood: false },
    });
  });
});
