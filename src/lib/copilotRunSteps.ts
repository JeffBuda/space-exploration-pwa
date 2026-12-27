/**
 * The steps that finish a parsed line without a confirm step: copy the chat log, answer a read
 * at once, or run an outright order. Each takes the session and returns the next one, plus the
 * engine actions and effect the host performs.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  append,
  idle,
  mark,
  replyWith,
  reminder,
  say,
  type CopilotStep,
} from './copilotChatMessages';
import { failureText } from './copilotFallbacks';
import { planCopilotCommand } from './copilotPlanner';
import { withWorkingPrompts } from './copilotPromptCheck';
import { EMPTY_CONVERSATION_CONTEXT, forgetOptions } from './copilotConversation';
import { howFollowUpText, isHowFollowUp } from './copilotHowFollowUp';
import { destinationReplyText, isDestinationQuestion } from './copilotReferences';
import { isAbilityQuestion } from './copilotNormalization';
import { questionReply } from './copilotSpeechReplies';
import type { ParsedCopilotProposal } from './shipCopilotParser';
import type { CopilotCommand, CopilotPlan, CopilotSession } from './copilotTypes';

/** What the host does once a plan is confirmed: its actions and its effects. */
export function planOutputs(
  plan: CopilotPlan
): Pick<CopilotStep, 'actions' | 'effect' | 'hostEffect'> {
  const { actions, effect, hostEffect } = plan;
  return { actions, effect, ...(hostEffect === undefined ? {} : { hostEffect }) };
}

function withoutOptions(session: CopilotSession): CopilotSession {
  return { ...session, context: forgetOptions(session.context) };
}

/** A bare "how" after advice explains that recommendation; it is never a fresh question. */
export function howFollowUpStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number
): CopilotStep | null {
  if (!isHowFollowUp(input)) return null;
  const asked = append(withoutOptions(session), { role: 'user', text: input }, state, nowMs);
  const lastCopilot =
    [...asked.messages].reverse().find((message) => message.role === 'copilot')?.text ?? null;
  const reply = howFollowUpText(session.context.lastAdvice, lastCopilot, state);
  return idle(say(asked, reply + reminder(asked), state, nowMs));
}

/** Either contextual follow-up: a bare "how", or a destination/ETA question about the live trip. */
export function contextualStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number
): CopilotStep | null {
  return (
    howFollowUpStep(session, input, state, nowMs) ?? destinationStep(session, input, state, nowMs)
  );
}

/** "How long until we get there?" / "I mean our destination" answer with the live trip. */
function destinationStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number
): CopilotStep | null {
  if (!isDestinationQuestion(input)) return null;
  const text = destinationReplyText(state);
  if (text === null) return null;
  const asked = append(withoutOptions(session), { role: 'user', text: input }, state, nowMs);
  return idle(say(asked, text + reminder(asked), state, nowMs));
}

/** Read-only answers are given straight away: nothing to confirm. */
export function answerNow(
  session: CopilotSession,
  text: string,
  command: CopilotCommand,
  state: GameState,
  nowMs: number
): CopilotStep {
  const plan: CopilotPlan = planCopilotCommand(command, state, nowMs);
  const reply = plan.actions.length === 0 ? withWorkingPrompts(plan.reply, state) : plan.reply;
  return {
    session: replyWith(session, reply, command, text, state, nowMs),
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
  const plan = planCopilotCommand(command, state, nowMs);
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

/**
 * "clear" empties the chat: the messages, any proposal still waiting and what follow-ups may
 * refer to. The player's confirmation setting stays. One line is left so the chat is not blank.
 */
export function clearStep(session: CopilotSession, state: GameState, nowMs: number): CopilotStep {
  const emptied: CopilotSession = {
    messages: [],
    pending: null,
    context: EMPTY_CONVERSATION_CONTEXT,
    confirmations: session.confirmations,
  };
  return idle(say(emptied, 'Chat cleared.', state, nowMs));
}

/**
 * An order that needs no confirm step. A question about whether it is possible is answered, not
 * run; "clear" empties the session itself; every other order runs through the planner.
 */
export function orderStep(
  session: CopilotSession,
  asked: CopilotSession,
  text: string,
  proposal: ParsedCopilotProposal,
  state: GameState,
  nowMs: number
): CopilotStep {
  const { command } = proposal;
  if (command === null) return idle(asked);
  if (isAbilityQuestion(text)) {
    return idle(say(asked, questionReply(proposal) + reminder(asked), state, nowMs));
  }
  if (command.kind === 'clear_chat') return clearStep(session, state, nowMs);
  return executeNow(asked, text, command, proposal.note, state, nowMs);
}
