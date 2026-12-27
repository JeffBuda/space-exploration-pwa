import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { assertGameInvariants } from '@/test/stateInvariants';
import { BASE } from '@/test/phaseStates';
import { GAME_CONSTANTS } from './constants';
import { MAX_DEBUG_SEED_LENGTH, cleanDebugSeed } from './gameStateMachine.debugNewRun';
import type { GameState } from './gameStateMachine.types';

function newRun(state: GameState, payload: unknown): GameState {
  const next = gameReducer(deepFreeze(state), {
    type: 'DEBUG_NEW_RUN',
    payload: payload as { seed: string },
  });
  assertGameInvariants(next, 'DEBUG_NEW_RUN');
  return next;
}

describe('DEBUG_NEW_RUN', () => {
  it('starts a fresh run on the sector the seed makes, and flags it', () => {
    const rich = { ...BASE, credits: 999_999, elapsedSeconds: 5000 };
    const next = newRun(rich, { seed: 'bug-4711' });
    expect(next.originalSeed).toBe('bug-4711');
    expect(next.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(next.elapsedSeconds).toBe(0);
    expect(next.debug.commandUsed).toBe(true);
    expect(next.currentLocationId).toBe('sol');
  });

  it('still runs after the run ended in bankruptcy, like New run', () => {
    const bankrupt: GameState = {
      ...BASE,
      credits: -500,
      gamePhase: 'END_GAME',
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'Bankrupt',
        narrative: 'The run ended.',
      },
    };
    const next = newRun(bankrupt, { seed: 'again' });
    expect(next.originalSeed).toBe('again');
    expect(next.gamePhase).not.toBe('END_GAME');
    expect(next.endGameOutcome).toBeNull();
    expect(next.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
  });

  it('makes the same sector from the same seed, and another from another', () => {
    const a = newRun(BASE, { seed: 'same' });
    const b = newRun({ ...BASE, credits: 1 }, { seed: 'same' });
    expect(b.universeNodes).toEqual(a.universeNodes);
    expect(b.universeEdges).toEqual(a.universeEdges);
    expect(newRun(BASE, { seed: 'other' }).universeEdges).not.toEqual(a.universeEdges);
  });

  it('leaves the game alone for a seed that is not one short word', () => {
    for (const payload of [
      { seed: '' },
      { seed: 'two words' },
      { seed: 'x'.repeat(MAX_DEBUG_SEED_LENGTH + 1) },
      { seed: 12 },
      {},
      null,
      'seed',
    ]) {
      expect(newRun(BASE, payload).originalSeed).toBe(BASE.originalSeed);
    }
  });

  it('trims the seed and reads it from any payload shape', () => {
    expect(cleanDebugSeed({ seed: '  abc ' })).toBe('abc');
    expect(cleanDebugSeed({ seed: 'x'.repeat(MAX_DEBUG_SEED_LENGTH) })).toHaveLength(
      MAX_DEBUG_SEED_LENGTH
    );
    expect(cleanDebugSeed(undefined)).toBeNull();
  });
});
