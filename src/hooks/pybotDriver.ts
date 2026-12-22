/**
 * Effect-free, hook-free AutoPylot (`pybot`) driver for the mobile PWA (SPEC.md section 4, S8-2, PB-119).
 * Invoked from `usePersistentGame`'s existing tick/state path.
 * Zero React hooks, zero `useEffect`, zero timers.
 */
import { utf8Bytes } from '@/engine/gameStateMachine.pybot';
import type { GameDispatch, GameState, PyBotFaultSlice } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { appendPyBotConsole } from '@/lib/pybotConsole';
import { appendPyBotVmLog } from '@/lib/pybotVmLog';
import {
  checkPyBotScript,
  formatDebugVmLogs,
  formatPyBotCommand,
  observeGameForPyBot,
  toGameActions,
  toPyBotRunnerState,
  toPyBotSlice,
  type PyBotStepReducer,
} from '@/lib/pybotRuntime';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { isRegistryCallable } from '@/pybot/host/intents';
import { step } from '@/pybot/runner';

/** True while AutoPylot must wait: the welcome-back card is up, or the game raised a card or menu. */
export function isPyBotWaiting(state: GameState, welcomeBackOpen: boolean): boolean {
  return welcomeBackOpen || (state.lastDiscovery ?? null) !== null || state.systemMenuOpen;
}

function recordStepConsole(
  elapsedSeconds: number,
  consoleLines: readonly string[],
  commandText: string | null,
  fault: PyBotFaultSlice | null
): void {
  const entries: {
    readonly kind: 'print' | 'command' | 'fault';
    readonly message: string;
    readonly elapsedSeconds: number;
  }[] = consoleLines.map((line) => ({ kind: 'print', message: line, elapsedSeconds }));
  if (commandText !== null) {
    entries.push({ kind: 'command', message: `→ ${commandText}`, elapsedSeconds });
  }
  if (fault !== null) {
    entries.push({
      kind: 'fault',
      message: `${fault.kind} (line ${fault.line}): ${fault.message}`,
      elapsedSeconds,
    });
  }
  appendPyBotConsole(entries);
}

function buildCheckFault(diagnostics: readonly Diagnostic[]): PyBotFaultSlice {
  const first = diagnostics.at(0);
  return {
    kind: 'SyntaxError',
    message: first ? first.message : 'Script failed Check',
    line: first ? first.span.line : 1,
    col: first ? first.span.col : 1,
    stack: [],
    memoryKeys: [],
  };
}

function canDrivePyBot(state: GameState, waiting: boolean, enabled: boolean): boolean {
  if (!enabled || waiting || state.pybot.mode !== 'ACTIVE') return false;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') return false;
  return state.pybot.source.trim() !== '';
}

function recordStepVmTelemetry(params: {
  readonly elapsedSeconds: number;
  readonly elapsedMs: number;
  readonly commit: GameState['pybot'];
  readonly commandText: string | null;
  readonly result: ReturnType<typeof step<GameState>>;
}): void {
  const { elapsedSeconds, elapsedMs, commit, commandText, result } = params;
  const memoryBytes = result.usage?.memoryBytes ?? utf8Bytes(JSON.stringify(commit.memory));
  const instructions = result.usage?.instructions ?? 0;
  const peakStack = result.usage?.peakStack ?? 0;
  const allocations = result.usage?.allocations ?? 0;
  const entityId = commit.scriptId || 'autopylot';
  const debugLogEntries = formatDebugVmLogs(
    result.debugEvents,
    elapsedSeconds,
    'ship',
    entityId,
    memoryBytes
  );
  const message = commit.fault
    ? `AutoPylot fault ${commit.fault.kind} L${commit.fault.line} (${instructions} ops, ${elapsedMs}ms, ${memoryBytes} B)`
    : commandText
      ? `AutoPylot -> ${commandText} (${instructions} ops, stack ${peakStack}, ${elapsedMs}ms, ${memoryBytes} B)`
      : `AutoPylot step (${instructions} ops, stack ${peakStack}, ${elapsedMs}ms, ${memoryBytes} B)`;
  appendPyBotVmLog(
    [
      ...debugLogEntries,
      {
        elapsedSeconds,
        entityKind: 'ship',
        entityId,
        instructions,
        peakStack,
        allocations,
        memoryBytes,
        elapsedMs,
        faultKind: commit.fault?.kind,
        message,
      },
    ],
    Date.now()
  );
}

/**
 * Plain effect-free driver invoked from `usePersistentGame` on every applied state change.
 * Evaluates at most one PyBot step per distinct `elapsedSeconds`, dispatching a single atomic
 * `PYBOT_STEP` action whenever a run executes.
 */
export function drivePyBot(
  state: GameState,
  dispatch: GameDispatch,
  waiting: boolean,
  enabled = true,
  reduce: PyBotStepReducer = gameReducer
): boolean {
  if (!canDrivePyBot(state, waiting, enabled)) return false;

  const nowClock = (): number =>
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  const checked = checkPyBotScript(state.pybot.source, nowClock);
  if (!checked.ok) {
    const fault = buildCheckFault(checked.diagnostics);
    dispatch({
      type: 'PYBOT_STEP',
      payload: { commit: { ...state.pybot, mode: 'FAULT', fault }, actions: [] },
    });
    recordStepConsole(state.elapsedSeconds, [], null, fault);
    return true;
  }

  const startedAt = nowClock();
  const runnerState = toPyBotRunnerState(state.pybot, state.originalSeed);
  const result = step<GameState>(state, runnerState, {
    reduce: (current, action) => {
      const valid = toGameActions([action]).at(0);
      return valid !== undefined ? reduce(current, valid) : current;
    },
    observe: observeGameForPyBot,
    program: checked.program,
    callable: isRegistryCallable,
  });

  if (!result.executed && result.pauseReason !== null && result.pybot.mode === 'PAUSED') {
    dispatch({ type: 'PYBOT_PAUSE', payload: { reason: result.pauseReason } });
    return true;
  }
  if (!result.executed) return false;

  const elapsedMs = Math.max(0, Math.round((nowClock() - startedAt) * 100) / 100);
  const commit = toPyBotSlice(result.pybot, state.pybot.lastVerifiedSnapshot);
  const commandText =
    result.command !== null ? formatPyBotCommand(result.command.verb, result.command.args) : null;

  dispatch({
    type: 'PYBOT_STEP',
    payload: { commit, actions: toGameActions(result.actions) },
  });

  recordStepVmTelemetry({
    elapsedSeconds: state.elapsedSeconds,
    elapsedMs,
    commit,
    commandText,
    result,
  });

  if (result.logged) {
    recordStepConsole(state.elapsedSeconds, result.consoleLines, commandText, commit.fault);
  }
  return true;
}
