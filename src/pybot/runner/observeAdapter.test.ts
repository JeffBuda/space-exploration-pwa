import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { PHASE_STATES } from '@/test/phaseStates';
import { createObserver } from './observeAdapter';

describe('observeAdapter', () => {
  it('wraps a composition-root playkit observe() callback across phases', () => {
    const observer = createObserver<GameState>((state) => observe(state, REGISTRY));
    expect(observer(PHASE_STATES.STAR_SYSTEM_HUB)).toEqual(
      observe(PHASE_STATES.STAR_SYSTEM_HUB, REGISTRY)
    );
    expect(observer(PHASE_STATES.MINIGAME)).toEqual(observe(PHASE_STATES.MINIGAME, REGISTRY));
    expect(observer(PHASE_STATES.MINIGAME).activeMinigame).toBeTruthy();
  });
});
