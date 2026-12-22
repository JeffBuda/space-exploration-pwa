import type { DebugRunResult } from '../sim/debugSession';
import type { IdeChatStepResult } from '../sim/ideChat';
import {
  appendIdeLogs,
  logsFromChat,
  logsFromDebugRun,
  logsFromStep,
  logsFromTrial,
  type IdeLogEntry,
  type IdeLogFilter,
} from '../sim/ideLogs';
import type { StepSessionResult, TrialOutcome } from '../sim/session';
import type { IdeState } from './ideTypes';
import { debugSummary, stepSummary, trialSummary } from './runState';

function withLogs(state: IdeState, added: readonly IdeLogEntry[]): IdeState {
  return {
    ...state,
    ideLogs: appendIdeLogs(state.ideLogs, added),
    logSeq: state.logSeq + added.length,
  };
}

export function applyTrialCompleted(state: IdeState, outcome: TrialOutcome): IdeState {
  const added = logsFromTrial(outcome, state.gameState.elapsedSeconds, state.logSeq);
  return withLogs(
    {
      ...state,
      debugSession: null,
      lastTrial: outcome,
      lastRunSummary: trialSummary(outcome),
      consoleLines: outcome.status === 'check-error' ? [] : outcome.consoleLines,
      bottomTab: 'console',
    },
    added
  );
}

export function applyStepCompleted(state: IdeState, result: StepSessionResult): IdeState {
  const added = logsFromStep(result, result.state.elapsedSeconds, state.logSeq);
  return withLogs(
    {
      ...state,
      gameState: result.state,
      pybot: result.pybot,
      debugSession: null,
      lastTrial: null,
      lastRunSummary: stepSummary(result),
      lastCommands: result.lastCommands,
      consoleLines: result.consoleLines,
      bottomTab: 'console',
    },
    added
  );
}

export function applyDebugUpdated(state: IdeState, result: DebugRunResult): IdeState {
  const added = logsFromDebugRun(result, state.gameState.elapsedSeconds, state.logSeq);
  return withLogs(
    {
      ...state,
      debugSession: result,
      lastTrial: null,
      lastRunSummary: debugSummary(result),
      consoleLines: result.consoleLines,
    },
    added
  );
}

export function applyDebugFrameSelected(state: IdeState, index: number): IdeState {
  const pause = state.debugSession?.pause ?? null;
  if (state.debugSession === null || pause === null) {
    return state;
  }
  const maxIndex = Math.max(0, pause.frames.length - 1);
  const clamped = Math.max(0, Math.min(index, maxIndex));
  return {
    ...state,
    debugSession: { ...state.debugSession, selectedFrameIndex: clamped },
  };
}

export function applyChatSubmitted(
  state: IdeState,
  input: string,
  result: IdeChatStepResult
): IdeState {
  const added = logsFromChat(input, result, state.logSeq);
  return withLogs(
    {
      ...state,
      chat: result.chat,
      chatDraft: '',
      gameState: result.gameState,
    },
    added
  );
}

export function applyChatResolved(
  state: IdeState,
  label: string,
  result: IdeChatStepResult
): IdeState {
  const added = logsFromChat(label, result, state.logSeq);
  return withLogs(
    {
      ...state,
      chat: result.chat,
      gameState: result.gameState,
    },
    added
  );
}

export function applyLogFilter(state: IdeState, filter: IdeLogFilter): IdeState {
  return { ...state, logFilter: filter };
}
