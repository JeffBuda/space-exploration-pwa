import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import {
  cancelPending,
  confirmPending,
  EMPTY_COPILOT_SESSION,
  submitCopilotInput,
  type CopilotSession,
  type CopilotStep,
} from '@/lib/copilotSession';

export interface IdeChatStepResult {
  readonly chat: CopilotSession;
  readonly gameState: GameState;
  readonly appliedActions: readonly GameAction[];
  readonly replyText: string | null;
}

const deterministicNow = (state: GameState, chat: CopilotSession): number =>
  Math.round(state.elapsedSeconds * 1000) + chat.messages.length;

const deterministicUnit = (): number => 0.25;

function lastCopilotReply(session: CopilotSession): string | null {
  const last = session.messages.at(-1);
  return last?.role === 'copilot' ? last.text : null;
}

function applyStep(step: CopilotStep, gameState: GameState): IdeChatStepResult {
  const nextState = step.actions.reduce((acc, action) => gameReducer(acc, action), gameState);
  return {
    chat: step.session,
    gameState: nextState,
    appliedActions: step.actions,
    replyText: lastCopilotReply(step.session),
  };
}

export function createIdeChatSession(): CopilotSession {
  return EMPTY_COPILOT_SESSION;
}

export function sendIdeChat(
  chat: CopilotSession,
  rawInput: string,
  gameState: GameState
): IdeChatStepResult {
  const step = submitCopilotInput(
    chat,
    rawInput,
    gameState,
    deterministicNow(gameState, chat),
    deterministicUnit
  );
  return applyStep(step, gameState);
}

export function confirmIdeChat(chat: CopilotSession, gameState: GameState): IdeChatStepResult {
  const step = confirmPending(chat, gameState, deterministicNow(gameState, chat));
  return applyStep(step, gameState);
}

export function cancelIdeChat(chat: CopilotSession, gameState: GameState): IdeChatStepResult {
  const step = cancelPending(chat, gameState, deterministicNow(gameState, chat));
  return applyStep(step, gameState);
}
