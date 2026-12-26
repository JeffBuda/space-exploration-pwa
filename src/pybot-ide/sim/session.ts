import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { checkSource } from '@/pybot/check/check';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import type { CommandCall } from '@/pybot/host/planCommand';
import type { PlannedAction } from '@/pybot/host/plannedAction';
import { runAndPlan, type PlannedRunInput } from '@/pybot/host/runAndPlan';
import {
  activatePyBot,
  jsonToValue,
  knownMapOf,
  memoryKeySizes,
  step,
  tickCadenceFor,
  traceToStackFrames,
  valueToJson,
  type JsonObject,
  type PyBotFault,
  type PyBotState,
  type StepResult,
} from '@/pybot/runner';
import type { PyError } from '@/pybot/vm/errors';
import type { InstructionRecord } from '@/pybot/vm/instructionTrace';
import type { Usage } from '@/pybot/vm/run';
import type { Value } from '@/pybot/vm/values';
import type { LogTransition } from '@/components/elements/logRows';
import { MAX_LAST_COMMANDS } from './faultDump';
import { reduceAllLogged, unlogged, type LoggedState } from './loggedReduce';
import { observeIdeState } from './scriptView';

export { buildFaultDump, MAX_DUMP_BYTES, type FaultDumpInput } from './faultDump';
export { observeIdeState, scriptViewSnapshot } from './scriptView';
export { createSeedGameState } from './seedState';

export const DEFAULT_SEED = '1234';
const MAX_IDLE_TICKS = 15;

export type TrialOutcome =
  | { readonly status: 'check-error'; readonly diagnostics: readonly Diagnostic[] }
  | {
      readonly status: 'ok' | 'fault';
      readonly commandText: string;
      readonly plannedActions: readonly PlannedAction[];
      readonly memoryAfter: JsonObject;
      readonly usage: Usage;
      readonly consoleLines: readonly string[];
      readonly fault: PyBotFault | null;
      readonly trace: readonly InstructionRecord[];
    };

export interface StepSessionResult {
  readonly status: 'check-error' | 'ok' | 'fault' | 'idle';
  readonly state: GameState;
  readonly pybot: PyBotState;
  readonly commandText: string;
  readonly plannedActions: readonly PlannedAction[];
  readonly consoleLines: readonly string[];
  readonly usage: Usage | null;
  readonly lastCommands: readonly string[];
  readonly fault: PyBotFault | null;
  readonly diagnostics: readonly Diagnostic[];
  /** The instructions the script ran this step; empty when it did not run. */
  readonly trace: readonly InstructionRecord[];
  /** Every Log entry this step caused in the engine, oldest first. */
  readonly log: readonly LogTransition[];
}

export interface RunSummary {
  readonly mode: 'trial' | 'step';
  readonly status: 'check-error' | 'ok' | 'fault' | 'idle';
  readonly commandText: string;
  readonly actionTypes: readonly string[];
  readonly usage: Usage | null;
  readonly fault: PyBotFault | null;
  readonly diagnostics: readonly Diagnostic[];
}

const formatArgs = (args: CommandCall['args']): string =>
  args.map((arg) => (typeof arg === 'string' ? JSON.stringify(arg) : String(arg))).join(', ');

const formatCommand = (cmd: CommandCall | null): string =>
  cmd === null ? 'None' : `${cmd.verb}(${formatArgs(cmd.args)})`;

const faultFromError = (error: PyError, memory: Value): PyBotFault => ({
  kind: error.kind,
  message: error.message,
  line: error.span.line,
  col: error.span.col,
  stack: traceToStackFrames(error.trace),
  memoryKeys: memoryKeySizes(memory),
});

export function runTrial(source: string, state: GameState, pybot: PyBotState): TrialOutcome {
  const checked = checkSource(source);
  if (!checked.ok) return { status: 'check-error', diagnostics: checked.diagnostics };
  const startMemory = jsonToValue(pybot.memory);
  const input: PlannedRunInput = {
    observation: observeIdeState(state),
    runner: { offlineSeconds: pybot.offlineSeconds, runCount: pybot.counters.runs },
    map: knownMapOf(state),
    changesGame: (actions) => actions.reduce((acc, a) => gameReducer(acc, a), state) !== state,
    callable: () => true,
    vmOptions: { trace: true },
  };
  const { report, actions } = runAndPlan(checked.program, input, startMemory, pybot.rng);
  const fault =
    report.outcome.status === 'raised' ? faultFromError(report.outcome.error, startMemory) : null;
  const cmd =
    report.outcome.status === 'returned' && report.outcome.value.type === 'command'
      ? { verb: report.outcome.value.verb, args: report.outcome.value.args }
      : null;
  return {
    status: fault === null ? 'ok' : 'fault',
    commandText: formatCommand(cmd),
    plannedActions: actions,
    memoryAfter: valueToJson(report.memory),
    usage: report.usage,
    consoleLines: report.console,
    fault,
    trace: report.trace,
  };
}

function tickOnce(start: LoggedState): LoggedState {
  const { state } = start;
  const deltaMs = tickCadenceFor(state);
  const destId = state.activeHop?.toNodeId;
  const destPort =
    destId === undefined
      ? false
      : (new Map(Object.entries(state.universeNodes)).get(destId)?.hasSpaceport ?? false);
  return reduceAllLogged(start, [
    {
      type: 'TICK',
      payload: { deltaMs, deltaSeconds: deltaMs / 1000, destinationHasSpaceport: destPort },
    },
  ]);
}

interface SteppedRun {
  readonly logged: LoggedState;
  readonly result: StepResult;
}

function stepUntilRun(
  logged: LoggedState,
  pybot: PyBotState,
  deps: Parameters<typeof step<GameState>>[2],
  remaining: number
): SteppedRun {
  const { state } = logged;
  const result = step(state, pybot, deps);
  if (
    result.executed ||
    remaining <= 0 ||
    result.pybot.mode !== 'ACTIVE' ||
    state.gamePhase === 'END_GAME'
  ) {
    return { logged, result };
  }
  return stepUntilRun(tickOnce(logged), result.pybot, deps, remaining - 1);
}

const statusOf = (result: StepResult): StepSessionResult['status'] => {
  if (result.pybot.fault !== null) return 'fault';
  return result.executed ? 'ok' : 'idle';
};

function ensureActive(source: string, settled: GameState, pybot: PyBotState): PyBotState {
  if (pybot.mode === 'ACTIVE' && pybot.source === source) return pybot;
  return activatePyBot(pybot, {
    scriptId: 'ide',
    scriptName: 'IDE script',
    source,
    languageVersion: 1,
    resetMemory: false,
    nowSeconds: settled.elapsedSeconds,
  });
}

function checkErrorStep(
  state: GameState,
  pybot: PyBotState,
  lastCommands: readonly string[],
  diagnostics: readonly Diagnostic[]
): StepSessionResult {
  return {
    status: 'check-error',
    state,
    pybot,
    commandText: '',
    plannedActions: [],
    consoleLines: [],
    usage: null,
    lastCommands,
    fault: null,
    diagnostics,
    trace: [],
    log: [],
  };
}

function finishStep(
  stepped: LoggedState,
  result: StepResult,
  lastCommands: readonly string[]
): StepSessionResult {
  const commandText = formatCommand(result.command);
  const entry = result.pybot.fault === null ? commandText : `FAULT:${result.pybot.fault.kind}`;
  const nextCommands = result.executed
    ? [...lastCommands, entry].slice(-MAX_LAST_COMMANDS)
    : lastCommands;
  const applied = reduceAllLogged(stepped, result.actions);
  return {
    status: statusOf(result),
    state: applied.state,
    pybot: result.pybot,
    commandText,
    plannedActions: result.actions,
    consoleLines: result.consoleLines,
    usage: result.usage,
    lastCommands: nextCommands,
    fault: result.pybot.fault,
    diagnostics: [],
    trace: result.trace,
    log: applied.log,
  };
}

export function stepSession(
  source: string,
  state: GameState,
  pybot: PyBotState,
  lastCommands: readonly string[]
): StepSessionResult {
  const checked = checkSource(source);
  if (!checked.ok) return checkErrorStep(state, pybot, lastCommands, checked.diagnostics);
  const settled =
    state.minigames.pendingResult !== null
      ? reduceAllLogged(unlogged(state), [{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }])
      : unlogged(state);
  const deps = {
    reduce: (s: GameState, a: PlannedAction) => gameReducer(s, a),
    observe: observeIdeState,
    program: checked.program,
    callable: () => true,
    trace: true,
  };
  const { logged, result } = stepUntilRun(
    settled,
    ensureActive(source, settled.state, pybot),
    deps,
    MAX_IDLE_TICKS
  );
  return finishStep(logged, result, lastCommands);
}
