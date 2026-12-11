/**
 * The steps that finish a parsed line without a confirm step: copy the chat log, answer a read
 * at once, or run an outright order. Each takes the session and returns the next one, plus the
 * engine actions and effect the host performs.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { idle, mark, replyWith, reminder, say, type CopilotStep } from './copilotChatMessages';
import { failureText } from './copilotFallbacks';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCommand, CopilotPlan, CopilotSession } from './copilotTypes';

/** Read-only answers are given straight away: nothing to confirm. */
export function answerNow(
  session: CopilotSession,
  text: string,
  command: CopilotCommand,
  state: GameState,
  nowMs: number
): CopilotStep {
  const plan: CopilotPlan = planCopilotCommand(command, state);
  return {
    session: replyWith(session, plan.reply, command, text, state, nowMs),
    actions: plan.actions,
    effect: plan.effect,
  };
}

/**
 * A valid, fully resolved change the player ordered outright runs now, with no confirm step.
 * It is planned against the live state first, so a blocked plan is refused, not forced. A
 * proposal waiting from before is replaced, as a new proposal would replace it.
 */
export function executeNow(
  session: CopilotSession,
  text: string,
  command: CopilotCommand,
  note: string | null,
  state: GameState,
  nowMs: number
): CopilotStep {
  const plan = planCopilotCommand(command, state);
  if (plan.blocked) {
    const blocked = failureText('blocked_by_game_state', plan.blocked, state);
    return idle(say(session, blocked + reminder(session), state, nowMs));
  }
  const cleared = session.pending
    ? { ...mark(session, session.pending.messageId, 'replaced'), pending: null }
    : session;
  const replyText = note ? `${note}\n${plan.reply.text}` : plan.reply.text;
  return {
    session: replyWith(cleared, { ...plan.reply, text: replyText }, command, text, state, nowMs),
    actions: plan.actions,
    effect: plan.effect,
  };
}

/**
 * Copying the chat log changes nothing in the game, so it runs straight away —
 * no confirmation (the host reports the clipboard outcome as a follow-up
 * message). With no prior exchange there is nothing to copy.
 */
export function copyStep(
  session: CopilotSession,
  asked: CopilotSession,
  text: string,
  command: CopilotCommand,
  state: GameState,
  nowMs: number
): CopilotStep {
  if (session.messages.length === 0) {
    return idle(
      say(
        asked,
        "There's nothing to copy yet — we haven't talked yet. Ask me something first, then I can copy the chat log.",
        state,
        nowMs
      )
    );
  }
  return answerNow(asked, text, command, state, nowMs);
}
