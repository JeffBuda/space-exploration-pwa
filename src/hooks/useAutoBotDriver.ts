/**
 * Runs AutoBot on the game's one clock. Each applied tick (the clock's `elapsedSeconds` moved) the
 * engine planner names this tick's step and the actions go through the normal dispatch pipeline,
 * so every one is reduced, logged and saved like a player's. No timer of its own, and at most one
 * game action per tick: the planner (`planAutoBotStep`) decides everything; this hook only waits
 * for the right moment and sends what it is told.
 */
import { useEffect, useRef } from 'react';
import { planAutoBotStep, type StepReducer } from '@/engine/autobotStep';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';

export interface UseAutoBotDriverOptions {
  readonly state: GameState;
  readonly dispatch: GameDispatch;
  /** A shell overlay (welcome-back card, departure confirmation) is open: AutoBot waits. */
  readonly overlayOpen: boolean;
  /** The reducer that checks whether an action would change anything; the game's own by default. */
  readonly reduce?: StepReducer;
}

/** Modals the game state itself raises: a first discovery card or the system menu. */
function stateBlocksAutoBot(state: GameState): boolean {
  return (state.lastDiscovery ?? null) !== null || state.systemMenuOpen;
}

export function useAutoBotDriver({
  state,
  dispatch,
  overlayOpen,
  reduce = gameReducer,
}: UseAutoBotDriverOptions): void {
  const latest = useRef(state);
  const evaluatedAt = useRef<number | null>(null);
  const waiting = overlayOpen || stateBlocksAutoBot(state);
  const { elapsedSeconds } = state;

  useEffect(() => {
    latest.current = state;
  });

  useEffect(() => {
    const current = latest.current;
    if (waiting || current.autobot.mode !== 'ACTIVE') return;
    if (evaluatedAt.current === elapsedSeconds) return;
    evaluatedAt.current = elapsedSeconds;
    for (const action of planAutoBotStep(current, reduce)) dispatch(action);
  }, [elapsedSeconds, waiting, dispatch, reduce]);
}
