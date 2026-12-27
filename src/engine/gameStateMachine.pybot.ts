/**
 * Language-blind PyBot reducer handlers and arbitration rules (SPEC.md sections 4, 7, 8).
 * Pure and copy-on-write; imports nothing from `src/pybot/`.
 */
import { isRecord } from '@/lib/records';
import { COMMANDS } from './commands';
import type {
  GameAction,
  GameState,
  PyBotActivatePayload,
  PyBotFaultSlice,
  PyBotJsonObject,
  PyBotJsonValue,
  PyBotMode,
  PyBotPatchMemoryPayload,
  PyBotRngState,
  PyBotSlice,
} from './gameStateMachine.types';

export const PYBOT_SOURCE_MAX_BYTES = 32 * 1024;
export const PYBOT_MEMORY_MAX_BYTES = 64 * 1024;
export const PYBOT_MODES: readonly PyBotMode[] = ['IDLE', 'ACTIVE', 'PAUSED', 'FAULT', 'ENDED'];
const MT_STATE_LENGTH = 624;

export const INITIAL_PYBOT_SLICE: PyBotSlice = {
  mode: 'IDLE',
  scriptId: '',
  scriptName: '',
  source: '',
  lastVerifiedSnapshot: '',
  languageVersion: 1,
  memory: {},
  rng: { words: [], index: 0 },
  lastFingerprint: '',
  lastRunAtSeconds: null,
  nextHeartbeatAtSeconds: 0,
  offlineSeconds: 0,
  wakeAtSeconds: null,
  fault: null,
  counters: { runs: 0, commandsSent: 0 },
};

/**
 * Actions that never trigger captain override when dispatched outside `PYBOT_STEP`.
 * Includes passive UI/clock actions, AutoPylot config patches, and port sub-screen actions
 * (market, job board, bank) so AutoPylot holds cleanly while the captain visits port services
 * and resumes automatically once they leave. Manual flight/scan/mining always pauses.
 */
const PASSIVE_ACTIONS: ReadonlySet<GameAction['type']> = new Set([
  'TICK',
  'TIME_SKIP_CLICK',
  'TOGGLE_SYSTEM_MENU',
  'TOGGLE_DEBUG_CONSOLE',
  'DISMISS_FINANCIAL_ALERT',
  'SET_TUTORIAL_ENABLED',
  'RESET_TUTORIAL',
  'SET_TUTORIAL_SCREEN_UNDERSTOOD',
  'ENTER_MARKET',
  'LEAVE_MARKET',
  'EXECUTE_TRADE',
  'ENTER_JOB_BOARD',
  'LEAVE_JOB_BOARD',
  'ACCEPT_CONTRACT',
  'COMPLETE_CONTRACT',
  'ENTER_BANK',
  'LEAVE_BANK',
  'TAKE_LOAN',
  'PAYOFF_LOAN',
  'PYBOT_ACTIVATE',
  'PYBOT_PAUSE',
  'PYBOT_RESUME',
  'PYBOT_DEACTIVATE',
  'PYBOT_RESET_MEMORY',
  'PYBOT_PATCH_MEMORY',
  'PYBOT_STEP',
  'PROBE_STEP',
]);

/** UTF-8 byte count without DOM/Node globals so the engine remains portable. */
export function utf8Bytes(text: string): number {
  return encodeURIComponent(text).replace(/%[0-9A-F]{2}/g, '_').length;
}

function isPlainJsonValue(value: unknown, depth = 0): value is PyBotJsonValue {
  if (depth > 32) return false;
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isPlainJsonValue(item, depth + 1));
  if (!isRecord(value)) return false;
  return Object.entries(value).every(
    ([key, item]) => key !== '__proto__' && isPlainJsonValue(item, depth + 1)
  );
}

export function isValidPyBotMemory(value: unknown): value is PyBotJsonObject {
  if (!isRecord(value) || !isPlainJsonValue(value)) return false;
  return utf8Bytes(JSON.stringify(value)) <= PYBOT_MEMORY_MAX_BYTES;
}

export function isValidPyBotRng(value: unknown): value is PyBotRngState {
  if (!isRecord(value) || !Array.isArray(value.words)) return false;
  const len = value.words.length;
  if (len !== 0 && len !== MT_STATE_LENGTH) return false;
  const indexOk =
    typeof value.index === 'number' &&
    Number.isInteger(value.index) &&
    value.index >= 0 &&
    value.index <= MT_STATE_LENGTH;
  if (!indexOk) return false;
  return value.words.every(
    (word) => typeof word === 'number' && Number.isInteger(word) && word >= 0 && word <= 0xffffffff
  );
}

export function isValidPyBotFault(value: unknown): value is PyBotFaultSlice | null {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  return (
    typeof value.kind === 'string' &&
    typeof value.message === 'string' &&
    typeof value.line === 'number' &&
    Number.isInteger(value.line) &&
    typeof value.col === 'number' &&
    Number.isInteger(value.col) &&
    Array.isArray(value.stack) &&
    Array.isArray(value.memoryKeys)
  );
}

function isPyBotMode(value: unknown): value is PyBotMode {
  return typeof value === 'string' && PYBOT_MODES.some((mode) => mode === value);
}

const isNonNegFinite = (value: unknown): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isNullableNonNegFinite = (value: unknown): boolean => value === null || isNonNegFinite(value);

const isNonNegInt = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function hasValidSliceStrings(value: Record<string, unknown>): boolean {
  return (
    typeof value.scriptId === 'string' &&
    typeof value.scriptName === 'string' &&
    typeof value.source === 'string' &&
    utf8Bytes(value.source) <= PYBOT_SOURCE_MAX_BYTES &&
    typeof value.lastVerifiedSnapshot === 'string' &&
    utf8Bytes(value.lastVerifiedSnapshot) <= PYBOT_SOURCE_MAX_BYTES &&
    typeof value.lastFingerprint === 'string'
  );
}

function hasValidSliceNumbers(value: Record<string, unknown>): boolean {
  return (
    isNonNegInt(value.languageVersion) &&
    Number(value.languageVersion) >= 1 &&
    isNullableNonNegFinite(value.lastRunAtSeconds) &&
    isNonNegFinite(value.nextHeartbeatAtSeconds) &&
    isNonNegFinite(value.offlineSeconds) &&
    isNullableNonNegFinite(value.wakeAtSeconds)
  );
}

function hasValidSliceCounters(value: unknown): boolean {
  return isRecord(value) && isNonNegInt(value.runs) && isNonNegInt(value.commandsSent);
}

export function isValidPyBotSlice(value: unknown): value is PyBotSlice {
  if (!isRecord(value)) return false;
  return (
    isPyBotMode(value.mode) &&
    hasValidSliceStrings(value) &&
    hasValidSliceNumbers(value) &&
    hasValidSliceCounters(value.counters) &&
    isValidPyBotMemory(value.memory) &&
    isValidPyBotRng(value.rng) &&
    isValidPyBotFault(value.fault)
  );
}

export function handlePyBotActivate(state: GameState, payload: PyBotActivatePayload): GameState {
  if (!isRecord(payload)) return state;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') return state;
  if (
    typeof payload.scriptId !== 'string' ||
    payload.scriptId.trim() === '' ||
    typeof payload.scriptName !== 'string' ||
    typeof payload.source !== 'string' ||
    utf8Bytes(payload.source) > PYBOT_SOURCE_MAX_BYTES ||
    typeof payload.languageVersion !== 'number' ||
    !Number.isInteger(payload.languageVersion) ||
    payload.languageVersion < 1
  ) {
    return state;
  }
  const rng =
    payload.rng !== undefined && isValidPyBotRng(payload.rng) ? payload.rng : state.pybot.rng;
  const baseMemory = payload.resetMemory === true ? {} : state.pybot.memory;
  const nextMemory: PyBotJsonObject =
    payload.initialMemory !== undefined ? { ...baseMemory, ...payload.initialMemory } : baseMemory;
  if (!isValidPyBotMemory(nextMemory)) return state;
  return {
    ...state,
    pybot: {
      ...state.pybot,
      mode: 'ACTIVE',
      scriptId: payload.scriptId,
      scriptName: payload.scriptName,
      source: payload.source,
      lastVerifiedSnapshot: payload.source,
      languageVersion: payload.languageVersion,
      memory: nextMemory,
      rng,
      lastFingerprint: '',
      lastRunAtSeconds: null,
      nextHeartbeatAtSeconds: state.elapsedSeconds,
      offlineSeconds: 0,
      wakeAtSeconds: null,
      fault: null,
    },
  };
}

export function handlePyBotPause(state: GameState): GameState {
  if (state.pybot.mode !== 'ACTIVE') return state;
  return { ...state, pybot: { ...state.pybot, mode: 'PAUSED' } };
}

export function handlePyBotResume(state: GameState): GameState {
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') return state;
  if (state.pybot.mode !== 'PAUSED' && state.pybot.mode !== 'FAULT') return state;
  if (state.pybot.source.trim() === '') return state;
  return {
    ...state,
    pybot: {
      ...state.pybot,
      mode: 'ACTIVE',
      fault: null,
      lastFingerprint: '',
      lastRunAtSeconds: null,
    },
  };
}

export function handlePyBotDeactivate(state: GameState): GameState {
  if (state.pybot.mode === 'IDLE') return state;
  return {
    ...state,
    pybot: {
      ...state.pybot,
      mode: 'IDLE',
      lastFingerprint: '',
      lastRunAtSeconds: null,
      nextHeartbeatAtSeconds: 0,
      offlineSeconds: 0,
      wakeAtSeconds: null,
      fault: null,
    },
  };
}

export function handlePyBotResetMemory(state: GameState): GameState {
  return {
    ...state,
    pybot: {
      ...state.pybot,
      memory: {},
      lastFingerprint: '',
      lastRunAtSeconds: null,
    },
  };
}

/** Merge or replace validated JSON keys in `pybot.memory` without interrupting an active script. */
export function handlePyBotPatchMemory(
  state: GameState,
  payload: PyBotPatchMemoryPayload
): GameState {
  if (!isRecord(payload) || !isValidPyBotMemory(payload.patch)) return state;
  const nextMemory: PyBotJsonObject =
    payload.replace === true ? payload.patch : { ...state.pybot.memory, ...payload.patch };
  if (!isValidPyBotMemory(nextMemory)) return state;
  return {
    ...state,
    pybot: {
      ...state.pybot,
      memory: nextMemory,
      lastFingerprint: '',
      lastRunAtSeconds: null,
    },
  };
}

export function isAllowedStepAction(action: unknown): action is GameAction {
  if (!isRecord(action) || typeof action.type !== 'string') return false;
  const entry = Object.entries(COMMANDS).find(([key]) => key === action.type);
  return entry !== undefined && 'pybot' in entry[1];
}

/**
 * Atomic compound action `PYBOT_STEP`: applies planned PyBot-callable actions and the
 * runner's state commit together, or leaves `GameState` untouched if invalid or no-op.
 */
export function handlePyBotStep(
  state: GameState,
  payload: { readonly commit: PyBotSlice; readonly actions?: readonly GameAction[] },
  reduceSingle: (current: GameState, action: GameAction) => GameState
): GameState {
  if (!isRecord(payload)) return state;
  if (state.pybot.mode !== 'ACTIVE') return state;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') return state;
  if (!isValidPyBotSlice(payload.commit)) return state;
  const { commit } = payload;
  if (
    commit.counters.runs < state.pybot.counters.runs ||
    commit.counters.commandsSent < state.pybot.counters.commandsSent
  ) {
    return state;
  }
  const actions = payload.actions ?? [];
  if (!Array.isArray(actions) || !actions.every(isAllowedStepAction)) return state;
  const afterActions = actions.reduce<GameState>(
    (current, action) => reduceSingle(current, action),
    state
  );
  if (actions.length > 0 && afterActions === state) return state;
  const nextPybot: PyBotSlice =
    afterActions.gamePhase === 'END_GAME' && commit.mode === 'ACTIVE'
      ? { ...commit, mode: 'ENDED' }
      : commit;
  return { ...afterActions, pybot: nextPybot };
}

/**
 * Reducer post-hook enforcing captain override and END_GAME -> ENDED
 * after any non-`PYBOT_STEP` action runs.
 */
export function applyPyBotArbitration(
  before: GameState,
  after: GameState,
  action: GameAction
): GameState {
  if (
    action.type === 'PYBOT_STEP' ||
    action.type === 'RESET_NEW_RUN' ||
    action.type === 'DEBUG_NEW_RUN'
  )
    return after;
  if (after.gamePhase === 'END_GAME' && after.pybot.mode === 'ACTIVE') {
    return { ...after, pybot: { ...after.pybot, mode: 'ENDED' } };
  }
  if (
    before.pybot.mode === 'ACTIVE' &&
    after.pybot.mode === 'ACTIVE' &&
    !PASSIVE_ACTIONS.has(action.type) &&
    after !== before
  ) {
    return { ...after, pybot: { ...after.pybot, mode: 'PAUSED' } };
  }
  return after;
}
