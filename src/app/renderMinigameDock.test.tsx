import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { renderMinigameDock } from './renderPhases';

/**
 * The demo loop: start a practice run from Developer, finish it (here by the
 * d100 assist), and Continue must acknowledge the held result and land back on
 * the origin phase — with no chat command in between.
 */
describe('renderMinigameDock while a result is held', () => {
  it('offers Continue instead of the inert assist dock, and acknowledgement returns to the origin', async () => {
    const base = createInitialGameState('dock-seed');
    const started = gameReducer(base, {
      type: 'DEBUG_START_MINIGAME',
      payload: { kind: 'SOLDIERING_CIRCUIT', practice: true },
    });
    const held = gameReducer(started, { type: 'MINIGAME_ASSIST' });
    expect(held.minigames.pendingResult).not.toBeNull();

    const dispatch = vi.fn((_action: Parameters<typeof gameReducer>[1]): void => undefined);
    render(<>{renderMinigameDock(held, dispatch)}</>);
    expect(screen.queryByRole('button', { name: /Roll d100 instead/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue from Soldiering' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

    const settled = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(settled.gamePhase).toBe(base.gamePhase);
    expect(settled.minigames.active).toBeNull();
    expect(settled.minigames.pendingResult).toBeNull();

    // And the Developer menu can immediately start a different practice game.
    const next = gameReducer(settled, {
      type: 'DEBUG_START_MINIGAME',
      payload: { kind: 'SIGNAL_JAMMER', practice: true },
    });
    expect(next.gamePhase).toBe('MINIGAME');
    expect(next.minigames.active?.kind).toBe('SIGNAL_JAMMER');
  });

  it('shows the acknowledgement dock even when no game UI is registered for the run', () => {
    const base = createInitialGameState('dock-seed-2');
    const started = gameReducer(base, {
      type: 'DEBUG_START_MINIGAME',
      payload: { kind: 'SOLDIERING_CIRCUIT', practice: true },
    });
    const held = gameReducer(started, { type: 'MINIGAME_ABORT' });
    const orphaned = {
      ...held,
      minigames: { ...held.minigames, active: null },
    };
    render(<>{renderMinigameDock(orphaned, vi.fn())}</>);
    expect(screen.getByRole('button', { name: /Continue from/ })).toBeInTheDocument();
  });
});
