/**
 * Effect-free, hook-free PyBot driver for the mobile PWA (SPEC.md section 4, S8-2, PB-119).
 * Invoked from `usePersistentGame`'s existing tick/state path alongside `driveAutoBot`.
 * Zero React hooks, zero `useEffect`, zero timers.
 */
import type { GameDispatch, GameState, PyBotFaultSlice } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { appendPyBotConsole } from '@/lib/pybotConsole';
import {
  checkPyBotScript,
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

  const checked = checkPyBotScript(state.pybot.source);
  if (!checked.ok) {
    const fault = buildCheckFault(checked.diagnostics);
    dispatch({
      type: 'PYBOT_STEP',
      payload: { commit: { ...state.pybot, mode: 'FAULT', fault }, actions: [] },
    });
    recordStepConsole(state.elapsedSeconds, [], null, fault);
    return true;
  }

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

  if (result.pauseReason !== null && result.pybot.mode === 'PAUSED') {
    dispatch({ type: 'PYBOT_PAUSE', payload: { reason: result.pauseReason } });
    return true;
  }
  if (!result.executed) return false;

  const commit = toPyBotSlice(result.pybot);
  const commandText =
    result.command !== null ? formatPyBotCommand(result.command.verb, result.command.args) : null;

  dispatch({
    type: 'PYBOT_STEP',
    payload: { commit, actions: toGameActions(result.actions) },
  });

  if (result.logged) {
    recordStepConsole(state.elapsedSeconds, result.consoleLines, commandText, commit.fault);
  }
  return true;
}
