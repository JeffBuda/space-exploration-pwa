/**
 * Reducer side of the arcade minigames. Entering burns an attempt and fixes the seeded key;
 * the UI plays the sim locally and submits its input log; the reducer replays it and is the
 * only judge. A d100 assist is the always-available alternative to playing.
 */
import type { GameAction, GameState } from './gameStateMachine.types';
import { bumpMilestone } from './milestoneTracker';
import { MINIGAMES } from './minigames/registry';
import type { MinigameKind, MinigamesState } from './minigames/minigame.types';
import { lookup } from '@/lib/records';

export const INITIAL_MINIGAMES: MinigamesState = { attempts: {}, active: null, lastAssist: null };

function laneOf(state: GameState): string {
  const hop = state.activeHop;
  return hop ? `${hop.fromNodeId}>${hop.toNodeId}` : state.currentLocationId;
}

/** Enters `kind`: counts the attempt (burned on entry) and fixes the seeded key of this run. */
export function beginMinigame(state: GameState, kind: MinigameKind): GameState {
  const context = `${kind}::${laneOf(state)}`;
  const attempt = (lookup(state.minigames.attempts, context) ?? 0) + 1;
  return {
    ...state,
    gamePhase: MINIGAMES[kind].phase,
    minigames: {
      attempts: { ...state.minigames.attempts, [context]: attempt },
      active: { kind, key: `${state.originalSeed}::${context}::${attempt}`, attempt },
      lastAssist: null,
    },
  };
}

function leaveMinigame(state: GameState): GameState {
  return { ...state, minigames: { ...state.minigames, active: null } };
}

interface Outcomes {
  readonly win: (state: GameState) => GameState;
  readonly lose: (state: GameState) => GameState;
}

const OUTCOMES: Readonly<Record<MinigameKind, Outcomes>> = {
  SIGNAL_JAMMER: {
    win: (state) => ({
      ...leaveMinigame(state),
      gamePhase: 'IN_TRANSIT',
      milestones: bumpMilestone(state.milestones, 'piratesEvadedCount'),
    }),
    lose: (state) => ({ ...leaveMinigame(state), gamePhase: 'PIRATE_LOSS' }),
  },
};

function settle(state: GameState, kind: MinigameKind, won: boolean): GameState {
  const outcomes = OUTCOMES[kind];
  return won ? outcomes.win(state) : outcomes.lose(state);
}

/** The player gives up or the pirates win without a roll: the active minigame is lost. */
export function failActiveMinigame(state: GameState): GameState {
  return settle(state, state.minigames.active?.kind ?? 'SIGNAL_JAMMER', false);
}

/** Replays the submitted log; ignored unless a minigame of this phase is active. */
export function handleMinigameSubmit(state: GameState, action: GameAction): GameState {
  const { active } = state.minigames;
  if (action.type !== 'MINIGAME_SUBMIT' || !active) return state;
  const binding = MINIGAMES[active.kind];
  if (state.gamePhase !== binding.phase) return state;
  return settle(state, active.kind, binding.judge(active.key, action.payload.log).won);
}

/** Takes the deterministic d100 assist for the active minigame; the roll is kept for display. */
export function handleMinigameAssist(state: GameState): GameState {
  const { active } = state.minigames;
  if (!active) return state;
  const binding = MINIGAMES[active.kind];
  if (state.gamePhase !== binding.phase) return state;
  const roll = binding.assistRoll(active.key);
  const rolled: GameState = { ...state, minigames: { ...state.minigames, lastAssist: roll } };
  return settle(rolled, active.kind, roll.succeeded);
}
