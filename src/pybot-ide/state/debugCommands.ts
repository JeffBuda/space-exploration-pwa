import type { Dispatch } from 'react';
import {
  countBreakpointEvents,
  debugPauseAtEntry,
  debugStepInto,
  debugStepOver,
  startDebugRun,
  type DebugRunResult,
} from '../sim/debugSession';
import { cancelIdeChat, confirmIdeChat, sendIdeChat } from '../sim/ideChat';
import type { IdeLogFilter } from '../sim/ideLogs';
import { activeScript, type IdeAction, type IdeState } from './ideState';

export interface DebugAndChatCommands {
  readonly debugRun: () => void;
  readonly debugPause: () => void;
  readonly debugStepInto: () => void;
  readonly debugNextStep: () => void;
  readonly selectDebugFrame: (index: number) => void;
  readonly draftChat: (draft: string) => void;
  readonly sendChat: () => void;
  readonly confirmChat: () => void;
  readonly cancelChat: () => void;
  readonly selectLogFilter: (filter: IdeLogFilter) => void;
  readonly clearLogs: () => void;
}

function nextStepResult(source: string, state: IdeState, mode: 'into' | 'over'): DebugRunResult {
  const current = state.debugSession;
  if (current?.status !== 'paused' || current.pause === null) {
    return debugPauseAtEntry(source, state.gameState, state.pybot);
  }
  const skipBreakpoints = countBreakpointEvents(current.debugEvents);
  const fromBreakpoint = current.pause.reason === 'breakpoint';
  if (mode === 'into') {
    return debugStepInto(source, state.gameState, state.pybot, {
      stepCount: current.pause.stepCount,
      skipBreakpoints,
      fromBreakpoint,
    });
  }
  return debugStepOver(source, state.gameState, state.pybot, {
    stepCount: current.pause.stepCount,
    depth: Math.max(1, current.pause.frames.length),
    skipBreakpoints,
    fromBreakpoint,
  });
}

function debugRunnerCommands(
  state: IdeState,
  dispatch: Dispatch<IdeAction>
): Pick<
  DebugAndChatCommands,
  'debugRun' | 'debugPause' | 'debugStepInto' | 'debugNextStep' | 'selectDebugFrame'
> {
  const activeSource = (): string => activeScript(state)?.record.source ?? '';
  return {
    debugRun: () => {
      const skip =
        state.debugSession?.status === 'paused'
          ? countBreakpointEvents(state.debugSession.debugEvents)
          : 0;
      dispatch({
        type: 'debugUpdated',
        result: startDebugRun(activeSource(), state.gameState, state.pybot, skip),
      });
    },
    debugPause: () => {
      if (state.debugSession?.status === 'paused') return;
      dispatch({
        type: 'debugUpdated',
        result: debugPauseAtEntry(activeSource(), state.gameState, state.pybot),
      });
    },
    debugStepInto: () => {
      dispatch({ type: 'debugUpdated', result: nextStepResult(activeSource(), state, 'into') });
    },
    debugNextStep: () => {
      dispatch({ type: 'debugUpdated', result: nextStepResult(activeSource(), state, 'over') });
    },
    selectDebugFrame: (index) => {
      dispatch({ type: 'debugFrameSelected', index });
    },
  };
}

function chatCommands(
  state: IdeState,
  dispatch: Dispatch<IdeAction>
): Pick<DebugAndChatCommands, 'draftChat' | 'sendChat' | 'confirmChat' | 'cancelChat'> {
  return {
    draftChat: (draft) => {
      dispatch({ type: 'chatDrafted', draft });
    },
    sendChat: () => {
      const input = state.chatDraft.trim();
      if (input === '') return;
      dispatch({
        type: 'chatSubmitted',
        input,
        result: sendIdeChat(state.chat, input, state.gameState),
      });
    },
    confirmChat: () => {
      if (state.chat.pending === null) return;
      dispatch({
        type: 'chatResolved',
        label: 'confirm',
        result: confirmIdeChat(state.chat, state.gameState),
      });
    },
    cancelChat: () => {
      if (state.chat.pending === null) return;
      dispatch({
        type: 'chatResolved',
        label: 'cancel',
        result: cancelIdeChat(state.chat, state.gameState),
      });
    },
  };
}

function logCommands(
  dispatch: Dispatch<IdeAction>
): Pick<DebugAndChatCommands, 'selectLogFilter' | 'clearLogs'> {
  return {
    selectLogFilter: (filter) => {
      dispatch({ type: 'logFilterSelected', filter });
    },
    clearLogs: () => {
      dispatch({ type: 'logsCleared' });
    },
  };
}

export function debugAndChatCommands(
  state: IdeState,
  dispatch: Dispatch<IdeAction>
): DebugAndChatCommands {
  return {
    ...debugRunnerCommands(state, dispatch),
    ...chatCommands(state, dispatch),
    ...logCommands(dispatch),
  };
}
