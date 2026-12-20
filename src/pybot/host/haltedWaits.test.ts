import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { PHASE_STATES } from '@/test/phaseStates';
import { tickFor } from '@/test/warpAction';

/**
 * Charter S3-2 (PB-149, SPEC.md safe-idle table): while PyBot is halted, an open minigame and a pirate toll wait for a
 * human. Oracle: the real reducer. Ticks are the only clock a halted PyBot leaves running, so a thousand of them must
 * not move the phase.
 */

const TICKS = 1000;

function afterTicks(state: GameState): GameState {
  return Array.from({ length: TICKS }).reduce<GameState>(
    (current) => gameReducer(current, tickFor(60)),
    state
  );
}

describe('charter S3-2 (PB-149): an open minigame or a pending toll never times out while PyBot is halted', () => {
  it.each([
    ['MINIGAME', PHASE_STATES.MINIGAME],
    ['PIRATE_LOSS', PHASE_STATES.PIRATE_LOSS],
  ] as const)('keeps the %s phase after %i ticks', (phase, state) => {
    expect(afterTicks(state).gamePhase).toBe(phase);
  });

  it('keeps the open minigame itself, not only its phase', () => {
    const before = PHASE_STATES.MINIGAME.minigames.active;
    expect(afterTicks(PHASE_STATES.MINIGAME).minigames.active).toEqual(before);
  });
});
