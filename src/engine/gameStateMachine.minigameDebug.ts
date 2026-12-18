/**
 * Debug tuning of the arcade minigames. Overrides live in `state.debug`, are validated against the
 * game's `ParamSpec` list, and are copied into `active.params` when a run starts, so a replay never
 * depends on later tuning.
 */
import type { DebugState, GameAction, GameState } from './gameStateMachine.types';
import type { EngineEnv } from './engineEnv';
import type { MinigameTuning, Params } from './minigames/minigame.types';
import { clampParam } from './minigames/params';
import { beginLiveMinigame, beginMinigame } from './gameStateMachine.minigames';
import { isRecord, lookup } from '@/lib/records';

export const INITIAL_DEBUG: DebugState = { minigameTuning: {}, tuned: false, commandUsed: false };

/** Every `DEBUG_*` action marks the run, even one the reducer then rejects: the attempt is the disclosure. */
export function markDebugCommandUsed(state: GameState, action: GameAction): GameState {
  if (!action.type.startsWith('DEBUG_') || state.debug.commandUsed) return state;
  return { ...state, debug: { ...state.debug, commandUsed: true } };
}

function withTuning(state: GameState, tuning: MinigameTuning): GameState {
  const tuned = Object.values(tuning).some((params) => Object.keys(params).length > 0);
  return { ...state, debug: { ...state.debug, minigameTuning: tuning, tuned } };
}

function withoutParam(params: Params | undefined, paramId: string): Params {
  return Object.fromEntries(Object.entries(params ?? {}).filter(([id]) => id !== paramId));
}

function setParam(env: EngineEnv, state: GameState, action: GameAction): GameState {
  if (action.type !== 'DEBUG_SET_MINIGAME_PARAM' || !isRecord(action.payload)) return state;
  const { kind, paramId, value } = action.payload;
  const spec = env.minigames.get(kind)?.params.find((candidate) => candidate.id === paramId);
  if (!spec || typeof value !== 'number' || !Number.isFinite(value)) return state;
  const clamped = clampParam(spec, value);
  const kept = withoutParam(lookup(state.debug.minigameTuning, kind), paramId);
  const overrides: Params = clamped === spec.default ? kept : { ...kept, [paramId]: clamped };
  return withTuning(state, { ...state.debug.minigameTuning, [kind]: overrides });
}

function resetParams(state: GameState, action: GameAction): GameState {
  if (action.type !== 'DEBUG_RESET_MINIGAME_PARAMS' || !isRecord(action.payload)) return state;
  const { kind, paramId } = action.payload;
  const tuning = Object.entries(state.debug.minigameTuning).flatMap<
    readonly [string, Params | undefined]
  >(([key, params]) => {
    if (kind !== undefined && key !== kind) return [[key, params]];
    return paramId === undefined ? [] : [[key, withoutParam(params, paramId)]];
  });
  return withTuning(state, Object.fromEntries(tuning));
}

/**
 * Starts a run now. A practice run (the default) can start from any phase, burns no attempt and applies
 * no outcome; a live run needs the game's own start rule, burns an attempt and applies the outcome.
 */
function startMinigame(env: EngineEnv, state: GameState, action: GameAction): GameState {
  if (action.type !== 'DEBUG_START_MINIGAME' || !isRecord(action.payload) || state.minigames.active)
    return state;
  const { kind, practice = true } = action.payload;
  if (!env.minigames.get(kind) || state.gamePhase === 'MINIGAME') return state;
  if (practice) return beginMinigame(env, state, kind, undefined, true);
  return beginLiveMinigame(env, state, kind);
}

export function createDebugHandlers(env: EngineEnv) {
  return {
    DEBUG_SET_MINIGAME_PARAM: (state: GameState, action: GameAction) =>
      setParam(env, state, action),
    DEBUG_RESET_MINIGAME_PARAMS: resetParams,
    DEBUG_START_MINIGAME: (state: GameState, action: GameAction) =>
      startMinigame(env, state, action),
  };
}
