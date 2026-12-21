/**
 * Pure PyBot check, RNG seeding, and read-only Trial run helpers shared across
 * the effect-free driver (`src/hooks/pybotDriver.ts`), the Comms PyBot tab,
 * and StarBot (`pybot test` / `pybot activate`). No DOM globals, no React, no effects.
 */
import { isAllowedStepAction } from '@/engine/gameStateMachine.pybot';
import type {
  GameAction,
  GameState,
  PyBotFaultSlice,
  PyBotRngState,
  PyBotSlice,
} from '@/engine/gameStateMachine.types';
import { gameMinigameRegistry, gameReducer } from '@/game/gameReducer';
import { checkSource, type CheckOutcome } from '@/pybot/check/check';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { isRegistryCallable } from '@/pybot/host/intents';
import type { PlannedAction } from '@/pybot/host/plannedAction';
import { runAndPlan } from '@/pybot/host/runAndPlan';
import {
  jsonToValue,
  knownMapOf,
  observeWithRegistry,
  valueToJson,
  type PyBotFault,
  type PyBotState,
  type RunnerGameState,
} from '@/pybot/runner';
import type { ErrorKind } from '@/pybot/vm/errors';
import { seededRandom } from '@/pybot/vm/random/mersenne';

export type PyBotStepReducer = (state: GameState, action: GameAction) => GameState;

export function observeGameForPyBot(state: GameState) {
  return observeWithRegistry(state, gameMinigameRegistry);
}

interface CachedCheck {
  readonly source: string;
  readonly outcome: CheckOutcome;
}

let cachedCheck: CachedCheck | null = null;

/** Check a Python source string using the real PyBot static analyzer, cached by source text. */
export function checkPyBotScript(source: string): CheckOutcome {
  if (cachedCheck !== null && cachedCheck.source === source) {
    return cachedCheck.outcome;
  }
  const outcome = checkSource(source);
  cachedCheck = { source, outcome };
  return outcome;
}

/** Deterministic 32-bit FNV-1a integer hash of a seed string for seeding MT19937. */
function seedNumberFromString(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Build a deterministic MT19937 RNG state from a run seed string. */
export function seedPyBotRng(seed: string): PyBotRngState {
  return seededRandom(seedNumberFromString(seed));
}

const ERROR_KINDS: readonly ErrorKind[] = [
  'TypeError',
  'ValueError',
  'ZeroDivisionError',
  'KeyError',
  'IndexError',
  'NameError',
  'OverflowError',
  'RecursionError',
  'BudgetExceeded',
  'AllocationLimit',
  'MemoryLimit',
  'MemoryTypeError',
  'CommandRejected',
  'ReturnTypeError',
  'NotYetSupported',
];

function toErrorKind(kind: string): ErrorKind {
  return ERROR_KINDS.find((entry) => entry === kind) ?? 'ValueError';
}

function toRunnerFault(fault: PyBotFaultSlice | null): PyBotFault | null {
  if (fault === null) return null;
  return {
    kind: toErrorKind(fault.kind),
    message: fault.message,
    line: fault.line,
    col: fault.col,
    stack: fault.stack,
    memoryKeys: fault.memoryKeys,
  };
}

export function toPyBotRunnerState(slice: PyBotSlice, seed: string): PyBotState {
  const rng = slice.rng.words.length === 624 ? slice.rng : seedPyBotRng(seed);
  return {
    ...slice,
    rng,
    fault: toRunnerFault(slice.fault),
  };
}

export function toPyBotSlice(runner: PyBotState): PyBotSlice {
  return {
    mode: runner.mode,
    scriptId: runner.scriptId,
    scriptName: runner.scriptName,
    source: runner.source,
    languageVersion: runner.languageVersion,
    memory: runner.memory,
    rng: runner.rng,
    lastFingerprint: runner.lastFingerprint,
    lastRunAtSeconds: runner.lastRunAtSeconds,
    nextHeartbeatAtSeconds: runner.nextHeartbeatAtSeconds,
    offlineSeconds: runner.offlineSeconds,
    wakeAtSeconds: runner.wakeAtSeconds,
    fault: runner.fault,
    counters: runner.counters,
  };
}

/** Narrow read-only `PlannedAction` entries to validated PyBot-callable `GameAction`s (no casts). */
export function toGameActions(actions: readonly PlannedAction[]): readonly GameAction[] {
  return actions.filter(isAllowedStepAction);
}

export function formatPyBotCommand(verb: string, args: readonly (string | number)[]): string {
  const rendered = args.map((arg) => (typeof arg === 'string' ? JSON.stringify(arg) : String(arg)));
  return `${verb}(${rendered.join(', ')})`;
}

export interface PyBotTrialOutcome {
  readonly ok: boolean;
  readonly diagnostics: readonly Diagnostic[];
  readonly commandText: string | null;
  readonly plannedActionTypes: readonly string[];
  readonly consoleLines: readonly string[];
  readonly fault: { readonly kind: string; readonly line: number; readonly message: string } | null;
  readonly instructionsUsed: number;
  readonly memoryKeys: readonly string[];
}

/**
 * Run a read-only Trial run of `source` against `state` without mutating or dispatching.
 * Used by both the Comms PyBot tab ("Test now") and StarBot (`pybot test`).
 */
export function runPyBotTrial(
  state: GameState,
  source: string,
  reduce: PyBotStepReducer = gameReducer
): PyBotTrialOutcome {
  const checked = checkPyBotScript(source);
  if (!checked.ok) {
    return {
      ok: false,
      diagnostics: checked.diagnostics,
      commandText: null,
      plannedActionTypes: [],
      consoleLines: [],
      fault: null,
      instructionsUsed: 0,
      memoryKeys: Object.keys(state.pybot.memory),
    };
  }
  const runnerState = toPyBotRunnerState(state.pybot, state.originalSeed);
  const runnerGameState: RunnerGameState = state;
  const { report, actions } = runAndPlan(
    checked.program,
    {
      observation: observeGameForPyBot(state),
      runner: {
        offlineSeconds: state.pybot.offlineSeconds,
        runCount: state.pybot.counters.runs,
      },
      map: knownMapOf(runnerGameState),
      changesGame: (planned) => {
        const after = toGameActions(planned).reduce(
          (current, action) => reduce(current, action),
          state
        );
        return after !== state;
      },
      callable: isRegistryCallable,
    },
    jsonToValue(runnerState.memory),
    runnerState.rng
  );
  if (report.outcome.status === 'raised') {
    return {
      ok: false,
      diagnostics: [],
      commandText: null,
      plannedActionTypes: [],
      consoleLines: report.console,
      fault: {
        kind: report.outcome.error.kind,
        line: report.outcome.error.span.line,
        message: report.outcome.error.message,
      },
      instructionsUsed: report.usage.instructions,
      memoryKeys: Object.keys(state.pybot.memory),
    };
  }
  const commandText =
    report.outcome.value.type === 'command'
      ? formatPyBotCommand(report.outcome.value.verb, report.outcome.value.args)
      : null;
  return {
    ok: true,
    diagnostics: [],
    commandText,
    plannedActionTypes: actions.map((action) => action.type),
    consoleLines: report.console,
    fault: null,
    instructionsUsed: report.usage.instructions,
    memoryKeys: Object.keys(valueToJson(report.memory)),
  };
}
