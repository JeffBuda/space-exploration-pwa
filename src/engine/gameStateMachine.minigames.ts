/**
 * Reducer side of the arcade minigames. Entering burns an attempt and fixes the seeded key;
 * the UI plays the sim locally and submits its input log; the reducer replays it and is the
 * only judge. A d100 assist is the always-available alternative to playing.
 */
import type { GameAction, GameState } from './gameStateMachine.types';
import { MINIGAMES } from './minigames/registry';
import type { MinigameKind, MinigameResult, MinigamesState } from './minigames/minigame.types';
import { lookup } from '@/lib/records';

export const INITIAL_MINIGAMES: MinigamesState = { attempts: {}, active: null, lastAssist: null };

function laneOf(state: GameState): string {
  const hop = state.activeHop;
  return hop ? `${hop.fromNodeId}>${hop.toNodeId}` : state.currentLocationId;
}

/**
 * Enters `kind`: counts the attempt (burned on entry) and fixes the seeded key of this run.
 * `context` says what the attempt is for (a lane by default); each context counts on its own.
 */
export function beginMinigame(
  state: GameState,
  kind: MinigameKind,
  context: string = laneOf(state)
): GameState {
  const counter = `${kind}::${context}`;
  const attempt = (lookup(state.minigames.attempts, counter) ?? 0) + 1;
  return {
    ...state,
    gamePhase: MINIGAMES[kind].phase,
    minigames: {
      attempts: { ...state.minigames.attempts, [counter]: attempt },
      active: { kind, key: `${state.originalSeed}::${counter}::${attempt}`, attempt, context },
      lastAssist: null,
      lastResult: null,
    },
  };
}

function settle(state: GameState, kind: MinigameKind, won: boolean, finalMode: string): GameState {
  const binding = MINIGAMES[kind];
  const result: MinigameResult = {
    kind,
    context: state.minigames.active?.context ?? '',
    won,
    finalMode,
  };
  const settled: GameState = {
    ...state,
    minigames: { ...state.minigames, active: null, lastResult: result },
  };
  return won ? binding.onWin(settled) : binding.onLose(settled);
}

/** The player gives up or the pirates win without a roll: the active minigame is lost. */
export function failActiveMinigame(state: GameState): GameState {
  const kind = state.minigames.active?.kind ?? 'SIGNAL_JAMMER';
  return settle(state, kind, false, 'ABANDONED');
}

/** Replays the submitted log; ignored unless a minigame of this phase is active. */
export function handleMinigameSubmit(state: GameState, action: GameAction): GameState {
  const { active } = state.minigames;
  if (action.type !== 'MINIGAME_SUBMIT' || !active) return state;
  const binding = MINIGAMES[active.kind];
  if (state.gamePhase !== binding.phase) return state;
  const { won, finalMode } = binding.judge(active.key, action.payload.log);
  return settle(state, active.kind, won, finalMode);
}

/** Takes the deterministic d100 assist for the active minigame; the roll is kept for display. */
export function handleMinigameAssist(state: GameState): GameState {
  const { active } = state.minigames;
  if (!active) return state;
  const binding = MINIGAMES[active.kind];
  if (state.gamePhase !== binding.phase) return state;
  const roll = binding.assistRoll(active.key);
  const rolled: GameState = { ...state, minigames: { ...state.minigames, lastAssist: roll } };
  return settle(rolled, active.kind, roll.succeeded, 'ASSIST');
}
