/**
 * Pure PyBot check, RNG seeding, and read-only Trial run helpers shared across
 * the effect-free driver (`src/hooks/pybotDriver.ts`), the Comms PyBot tab,
 * and StarBot (`pybot test` / `pybot activate`). No DOM globals, no React, no effects.
 */
import { isAllowedStepAction, utf8Bytes } from '@/engine/gameStateMachine.pybot';
import type {
  GameAction,
  GameState,
  PyBotFaultSlice,
  PyBotRngState,
  PyBotSlice,
} from '@/engine/gameStateMachine.types';
import { gameMinigameRegistry, gameReducer } from '@/game/gameReducer';
import { appendPyBotVmLog, type PyBotVmEntityKind, type PyBotVmLogInput } from '@/lib/pybotVmLog';
import { checkSource, type CheckOutcome, type ScriptTarget } from '@/pybot/check/check';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { isRegistryCallable } from '@/pybot/host/intents';
import type { PlannedAction } from '@/pybot/host/plannedAction';
import { runAndPlan } from '@/pybot/host/runAndPlan';
import {
  hostMinigamePlan,
  isMinigamePhase,
  jsonToValue,
  knownMapOf,
  observeWithRegistry,
  valueToJson,
  type PyBotFault,
  type PyBotState,
  type RunnerGameState,
} from '@/pybot/runner';
import type { DebugEvent } from '@/pybot/vm/debugTypes';
import type { ErrorKind } from '@/pybot/vm/errors';
import { seededRandom } from '@/pybot/vm/random/mersenne';

export type PyBotStepReducer = (state: GameState, action: GameAction) => GameState;

export function observeGameForPyBot(state: GameState) {
  return observeWithRegistry(state, gameMinigameRegistry);
}

interface CachedCheck {
  readonly source: string;
  readonly target: ScriptTarget | undefined;
  readonly outcome: CheckOutcome;
}

let cachedCheck: CachedCheck | null = null;

/** Check a Python source string using the real PyBot static analyzer, cached by source text and target. */
export function checkPyBotScript(
  source: string,
  nowMs: () => number = () => 0,
  target?: ScriptTarget
): CheckOutcome {
  if (cachedCheck !== null && cachedCheck.source === source && cachedCheck.target === target) {
    return cachedCheck.outcome;
  }
  const startedAt = nowMs();
  const outcome = target === undefined ? checkSource(source) : checkSource(source, { target });
  const finishedAt = nowMs();
  const checkDurationMs = Math.max(0, Math.round((finishedAt - startedAt) * 100) / 100);
  appendPyBotVmLog(
    [
      {
        elapsedSeconds: 0,
        entityKind: 'check',
        entityId: 'check',
        instructions: 0,
        peakStack: 0,
        allocations: 0,
        memoryBytes: 0,
        elapsedMs: checkDurationMs,
        checkDurationMs,
        faultKind: outcome.ok ? undefined : 'CheckError',
        message: outcome.ok
          ? `Check passed in ${checkDurationMs}ms`
          : `Check failed (${outcome.diagnostics.length} diagnostic${outcome.diagnostics.length === 1 ? '' : 's'}) in ${checkDurationMs}ms`,
      },
    ],
    finishedAt
  );
  cachedCheck = { source, target, outcome };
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
  'SyntaxError',
  'ImportError',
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

export function toPyBotSlice(runner: PyBotState, lastVerifiedSnapshot = ''): PyBotSlice {
  return {
    mode: runner.mode,
    scriptId: runner.scriptId,
    scriptName: runner.scriptName,
    source: runner.source,
    lastVerifiedSnapshot,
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

/** Format in-game `pybot.v1.debug` safe no-op events for the `PythonVM` observability log. */
export function formatDebugVmLogs(
  events: readonly DebugEvent[],
  elapsedSeconds: number,
  entityKind: PyBotVmEntityKind,
  entityId: string,
  memoryBytes: number
): readonly PyBotVmLogInput[] {
  return events.map((event) => {
    const detail =
      event.valueRepr !== undefined
        ? ` => ${event.valueRepr}`
        : event.memoryBytes !== undefined
          ? ` (${event.memoryBytes} B)`
          : '';
    return {
      elapsedSeconds,
      entityKind,
      entityId,
      instructions: 0,
      peakStack: 0,
      allocations: 0,
      memoryBytes: event.memoryBytes ?? memoryBytes,
      elapsedMs: 0,
      debugEvent: event.kind,
      message: `pybot.v1.debug.${event.kind}() no-op at L${event.line}:${event.col}${detail}`,
    };
  });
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

/** A minigame trial: the host resolves the d100 roll itself, so the script is never run. */
function minigameTrial(state: GameState, reduce: PyBotStepReducer): PyBotTrialOutcome {
  const plan = hostMinigamePlan(state);
  const valid =
    plan !== null &&
    isRegistryCallable(plan.action.type) &&
    toGameActions([plan.action]).reduce((current, action) => reduce(current, action), state) !==
      state;
  return {
    ok: true,
    diagnostics: [],
    commandText: valid ? `${plan.command.verb}()` : null,
    plannedActionTypes: valid ? [plan.action.type] : [],
    consoleLines: ['Host resolves minigame via d100 roll (script skipped)'],
    fault: null,
    instructionsUsed: 0,
    memoryKeys: Object.keys(state.pybot.memory),
  };
}

/**
 * Run a read-only Trial run of `source` against `state` without mutating or dispatching.
 * Used by both the Comms PyBot tab ("Test now") and StarBot (`pybot test`).
 */
export function runPyBotTrial(
  state: GameState,
  source: string,
  reduce: PyBotStepReducer = gameReducer,
  nowMs: () => number = () => 0
): PyBotTrialOutcome {
  const checked = checkPyBotScript(source, nowMs, 'ship');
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
  if (isMinigamePhase(state)) {
    return minigameTrial(state, reduce);
  }
  const runnerState = toPyBotRunnerState(state.pybot, state.originalSeed);
  const runnerGameState: RunnerGameState = state;
  const startedAt = nowMs();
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
  const finishedAt = nowMs();
  const elapsedMs = Math.max(0, Math.round((finishedAt - startedAt) * 100) / 100);
  const memJson = valueToJson(report.memory);
  const memoryBytes = report.usage.memoryBytes || utf8Bytes(JSON.stringify(memJson));
  const debugLogEntries = formatDebugVmLogs(
    report.debugEvents,
    state.elapsedSeconds,
    'ship',
    state.pybot.scriptId || 'trial',
    memoryBytes
  );
  appendPyBotVmLog(
    [
      ...debugLogEntries,
      {
        elapsedSeconds: state.elapsedSeconds,
        entityKind: 'ship',
        entityId: state.pybot.scriptId || 'trial',
        instructions: report.usage.instructions,
        peakStack: report.usage.peakStack,
        allocations: report.usage.allocations,
        memoryBytes,
        elapsedMs,
        faultKind: report.outcome.status === 'raised' ? report.outcome.error.kind : undefined,
        message:
          report.outcome.status === 'raised'
            ? `Trial fault ${report.outcome.error.kind} (${report.usage.instructions} ops, ${elapsedMs}ms)`
            : `Trial ok (${report.usage.instructions} ops, stack ${report.usage.peakStack}, ${elapsedMs}ms, ${memoryBytes} B)`,
      },
    ],
    finishedAt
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
    report.outcome.status === 'returned' && report.outcome.value.type === 'command'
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
