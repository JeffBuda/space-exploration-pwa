/**
 * Handlers for the Signal Jammer pirate encounter. Each handler is pure and copy-on-write;
 * every outcome (jam, timeout, d100 skip) clears the live round and leaves PIRATE_ENCOUNTER.
 */
import type { GameAction, GameState } from './gameStateMachine.types';
import { countDown } from './clock';
import { bumpMilestone } from './milestoneTracker';
import {
  computeD100Roll,
  createJammerRound,
  currentJammerRound,
  isSignalJammed,
  retune,
} from './signalJammer';
import type { D100SkipRoll } from './signalJammer.types';

/** Starts the encounter's round: counts the ambush, which keys its seeded wave and d100 roll. */
export function beginAmbush(state: GameState): GameState {
  const counted: GameState = {
    ...state,
    pirates: { ...state.pirates, ambushCount: state.pirates.ambushCount + 1, lastRoll: null },
  };
  return {
    ...counted,
    gamePhase: 'PIRATE_ENCOUNTER',
    pirates: { ...counted.pirates, jammer: createJammerRound(counted) },
  };
}

/** The pirates are shaken off: the hop resumes and the evaded-pirates milestone counts. */
function evadeAmbush(state: GameState): GameState {
  return {
    ...state,
    gamePhase: 'IN_TRANSIT',
    pirates: { ...state.pirates, jammer: null },
    milestones: bumpMilestone(state.milestones, 'piratesEvadedCount'),
  };
}

/** The pirates win: on to PIRATE_LOSS, where the toll is taken. */
export function breachAmbush(state: GameState): GameState {
  return { ...state, gamePhase: 'PIRATE_LOSS', pirates: { ...state.pirates, jammer: null } };
}

/** Moves the jammer sliders; the ambush is evaded the moment both axes lock. Ignored elsewhere. */
export function handleSetJammerTuning(state: GameState, action: GameAction): GameState {
  if (state.gamePhase !== 'PIRATE_ENCOUNTER') return state;
  const { payload } = action as Extract<GameAction, { type: 'SET_JAMMER_TUNING' }>;
  const round = currentJammerRound(state);
  const tuning = retune(round.tuning, payload);
  if (isSignalJammed(round.wave, tuning)) return evadeAmbush(state);
  return { ...state, pirates: { ...state.pirates, jammer: { ...round, tuning } } };
}

function withRoll(state: GameState, roll: D100SkipRoll): GameState {
  return { ...state, pirates: { ...state.pirates, lastRoll: roll } };
}

/** Skips the jammer for the seeded d100 roll: at or above the threshold evades, below breaches. */
export function handleAcceptD100Roll(state: GameState): GameState {
  if (state.gamePhase !== 'PIRATE_ENCOUNTER') return state;
  const roll = computeD100Roll(state);
  const rolled = withRoll(state, roll);
  return roll.succeeded ? evadeAmbush(rolled) : breachAmbush(rolled);
}

/** One engine tick of the encounter: the time window shrinks, and an empty window is a breach. */
export function tickPirateEncounter(state: GameState, deltaSeconds: number): GameState {
  const round = currentJammerRound(state);
  const remainingSeconds = countDown(round.remainingSeconds, deltaSeconds);
  if (remainingSeconds <= 0) return breachAmbush(state);
  return { ...state, pirates: { ...state.pirates, jammer: { ...round, remainingSeconds } } };
}
