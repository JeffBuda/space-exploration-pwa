/**
 * Pure state machine for one Ship Co-Pilot chat session: the message history, the
 * single pending proposal, and the transcript export. Nothing here touches React,
 * the DOM or the engine's state — every step takes the session and returns the next
 * one, plus the engine actions / side effect the host (`useCopilotSession`) performs.
 *
 * Two-step flow: a recognized command becomes a pending proposal; only `confirm`
 * (button or typing yes / y / confirm / ok) re-plans it against the live state and
 * releases its actions. `cancel` drops it, and a new command replaces it.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { isOnboardingCommand } from './copilotOnboardingPlanner';
import { flourishReply, matchFlourish } from './chatFlourish';
import type {
  ConfirmationStatus,
  CopilotAdvisor,
  CopilotCommand,
  CopilotMessage,
  CopilotPlan,
  CopilotSession,
  PendingProposal,
} from './copilotTypes';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { isLocalInfoCommand } from './copilotLocalInfoPlanner';
import { isAnswerableNow, isImmediatelyAnsweredContract } from './copilotReadOnly';
import { EMPTY_CONVERSATION_CONTEXT, forgetOptions, liveContractList } from './copilotConversation';
import type { ContractListOrder } from './copilotContractIntents';
import { planCompoundRequest } from './copilotCompound';
import { compoundStep } from './copilotCompoundStep';
import { adviceStep, NO_ADVISOR } from './copilotAdviceStep';
import { spendLimitBreach } from './copilotConstraints';
import { resolveConversationReferences, type ReferenceOutcome } from './copilotReferences';
import {
  append,
  idle,
  mark,
  propose,
  reminder,
  rememberParse,
  replyWith,
  say,
  type CopilotStep,
} from './copilotChatMessages';
import { failureText, unparsedReply } from './copilotFallbacks';
import {
  parseConfirmation,
  parseCopilotCommand,
  type ParsedCopilotProposal,
} from './shipCopilotParser';

export const EMPTY_COPILOT_SESSION: CopilotSession = {
  messages: [],
  pending: null,
  context: EMPTY_CONVERSATION_CONTEXT,
};

export type { CopilotStep };

/** Drop the pending proposal as "Cancelled." */
export function cancelPending(
  session: CopilotSession,
  state: GameState,
  nowMs: number
): CopilotStep {
  if (!session.pending) return idle(session);
  const marked = mark(session, session.pending.messageId, 'cancelled');
  return idle(say({ ...marked, pending: null }, 'Cancelled.', state, nowMs));
}

/**
 * Run the pending proposal. It is planned again against `state` first, so a proposal
 * that went stale while it waited (Energy spent, screen changed) is refused, not forced.
 */
export function confirmPending(
  session: CopilotSession,
  state: GameState,
  nowMs: number
): CopilotStep {
  const pending = session.pending;
  if (!pending) return idle(session);
  const plan = planCopilotCommand(pending.command, state);
  const limitBreach =
    pending.maxCredits === undefined
      ? null
      : spendLimitBreach(pending.command, pending.maxCredits, state);
  const blocked = plan.blocked ?? limitBreach;
  const marked = mark(
    { ...session, pending: null },
    pending.messageId,
    blocked ? 'blocked' : 'confirmed'
  );
  if (blocked) {
    const reply = failureText('blocked_by_game_state', `I can't do that now. ${blocked}`, state);
    return idle(say(marked, reply, state, nowMs));
  }
  const reply = append(
    marked,
    {
      role: 'copilot',
      text: plan.reply.text,
      card: plan.reply.card,
      viewOnMap: plan.reply.viewOnMap,
    },
    state,
    nowMs
  );
  return { session: reply, actions: plan.actions, effect: plan.effect };
}

/** Deterministic reply for an unsafe speech act: acknowledged, never executed. */
function replyForSpeechAct(normalized: NormalizedInput, text: string, state: GameState): string {
  switch (normalized.speechAct) {
    case 'NEGATED_COMMAND':
      return "Okay — I won't do that. Tell me what you would like instead.";
    case 'QUESTION':
      return 'Happy to help with questions I can answer from the charts — try "where am I", "what\'s here", "what can I mine here", "status", or "what should I do next?".';
    case 'SUGGESTION':
      return 'That sounds like a suggestion. Shall I do it? Say yes to confirm.';
    case 'CONDITIONAL':
      return "I can't act on 'if'. Tell me what you want, and I'll propose it first.";
    case 'COMMAND':
    case 'UNKNOWN':
      return unparsedReply(text, state);
  }
}

/** The parse as the transcript records it: the interpretation, plus why it was refused. */
function describeProposal(proposal: ParsedCopilotProposal): string {
  if (proposal.rejection === null) return proposal.summary;
  return proposal.summary
    ? `${proposal.summary} (blocked: ${proposal.rejection})`
    : proposal.rejection;
}

/**
 * Handle one line typed by the player. `drawUnit` returns a uniform number in [0, 1); the
 * host injects it, so the chat flourish stays deterministic under test.
 */
export function submitCopilotInput(
  session: CopilotSession,
  rawInput: string,
  state: GameState,
  nowMs: number,
  drawUnit: () => number,
  advisor: CopilotAdvisor = NO_ADVISOR
): CopilotStep {
  const input = rawInput.trim();
  if (input === '') return idle(session);
  const flourish = matchFlourish(input);
  if (flourish) {
    const asked = append(session, { role: 'user', text: input }, state, nowMs);
    return idle(say(asked, flourishReply(flourish, drawUnit(), input), state, nowMs));
  }
  const answer = session.pending ? parseConfirmation(input) : null;
  if (answer) {
    const asked = append(
      session,
      { role: 'user', text: input, interpretation: answer },
      state,
      nowMs
    );
    return answer === 'confirm'
      ? confirmPending(asked, state, nowMs)
      : cancelPending(asked, state, nowMs);
  }

  return referenceStep(session, input, state, nowMs, advisor);
}

/** Resolve follow-up references first, then run the line through the same gates as before. */
function referenceStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const outcome: ReferenceOutcome = resolveConversationReferences(
    input,
    session.context,
    session.pending?.summary ?? null,
    state
  );
  if (outcome.kind === 'clarify') {
    const cleared = withoutOptions(session);
    const asked = append(
      cleared,
      { role: 'user', text: input, interpretation: 'unresolved reference' },
      state,
      nowMs
    );
    return idle(say(asked, outcome.question, state, nowMs));
  }
  if (outcome.kind === 'literal')
    return runText(withoutOptions(session), input, input, state, nowMs, advisor);
  const base = outcome.keepsOptions ? session : withoutOptions(session);
  return withEcho(runText(base, input, outcome.text, state, nowMs, advisor), outcome.echo);
}

function withoutOptions(session: CopilotSession): CopilotSession {
  return { ...session, context: forgetOptions(session.context) };
}

/** The echo sits above the reply, so the player sees what a reference was taken to mean. */
function withEcho(step: CopilotStep, echo: string): CopilotStep {
  const { messages } = step.session;
  if (messages.length === 0) return step;
  const last = messages[messages.length - 1];
  if (last.role !== 'copilot') return step;
  const edited = { ...last, text: `${echo}\n${last.text}` };
  return { ...step, session: { ...step.session, messages: [...messages.slice(0, -1), edited] } };
}

/**
 * Run one line, which may be a rewritten follow-up. `input` is what the player typed, and
 * `text` is what the parser reads.
 */
function runText(
  session: CopilotSession,
  input: string,
  text: string,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const compound = planCompoundRequest(text, state);
  if (compound) return compoundStep(session, input, text, compound, state, nowMs);
  const normalized = normalizeCopilotInput(text);
  const onboarding = detectOnboardingCommand(text) !== null;

  // Questions, suggestions, negations and conditionals are unsafe speech acts:
  // they are answered or clarified, never turned into a mutation proposal.
  // Onboarding questions are read-only and keep going through the parser.
  if (!onboarding && normalized.speechAct !== 'COMMAND' && normalized.speechAct !== 'UNKNOWN') {
    return speechActStep(session, input, text, normalized, state, nowMs, advisor);
  }
  const proposal = parseCopilotCommand(
    normalized.normalized,
    state,
    contractOrderOf(session, state)
  );
  return parsedStep(session, input, text, proposal, false, state, nowMs, advisor);
}

/** A question is answered at once only when it names a read-only command that changes nothing. */
function speechActStep(
  session: CopilotSession,
  input: string,
  text: string,
  normalized: NormalizedInput,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  if (normalized.speechAct === 'QUESTION') {
    const proposal = parseCopilotCommand(
      normalized.normalized,
      state,
      contractOrderOf(session, state)
    );
    if (proposal && isAnswerableNow(proposal, state)) {
      return parsedStep(session, input, text, proposal, true, state, nowMs, advisor);
    }
  }
  const asked = append(
    session,
    {
      role: 'user',
      text: input,
      interpretation: `${normalized.speechAct.toLowerCase()}: ${normalized.normalized}`,
    },
    state,
    nowMs
  );
  return idle(
    say(asked, replyForSpeechAct(normalized, text, state) + reminder(asked), state, nowMs)
  );
}

/** The contract lists shown earlier in this scope, for index follow-ups. */
function contractOrderOf(session: CopilotSession, state: GameState): ContractListOrder | null {
  const memory = liveContractList(session.context, state);
  return memory === null
    ? null
    : {
        availableIds: memory.availableIds,
        activeIds: memory.activeIds,
        lastKind: memory.lastKind,
      };
}

/** Remember what the line named, then answer it, propose it, or refuse it. */
function parsedStep(
  session: CopilotSession,
  input: string,
  text: string,
  proposal: ParsedCopilotProposal | null,
  answersQuestion: boolean,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const learned = rememberParse(session, text, proposal?.options ?? [], state, {
    command: proposal?.command ?? null,
    clarification: proposal?.contractClarification,
  });
  const interpretation = proposal ? describeProposal(proposal) : undefined;
  const asked = append(learned, { role: 'user', text: input, interpretation }, state, nowMs);
  if (!proposal) {
    return idle(say(asked, unparsedReply(text, state) + reminder(asked), state, nowMs));
  }
  if (proposal.command === null) {
    return idle(say(asked, (proposal.rejection ?? '') + reminder(asked), state, nowMs));
  }
  if (proposal.rejection !== null) {
    const blocked = failureText('blocked_by_game_state', proposal.rejection, state);
    return idle(say(asked, blocked + reminder(asked), state, nowMs));
  }
  if (proposal.command.kind === 'export') {
    return copyStep(session, asked, text, proposal.command, state, nowMs);
  }
  if (proposal.command.kind === 'advice') {
    return adviceStep(asked, text, proposal.command, state, nowMs, advisor);
  }
  if (
    answersQuestion ||
    isOnboardingCommand(proposal.command) ||
    isLocalInfoCommand(proposal.command) ||
    isImmediatelyAnsweredContract(proposal.command)
  ) {
    return answerNow(asked, text, proposal.command, state, nowMs);
  }
  const offer = { command: proposal.command, summary: proposal.summary, note: proposal.note };
  return idle(propose(asked, text, offer, state, nowMs));
}

/**
 * Copying the chat log changes nothing in the game, so it runs straight away —
 * no confirmation (the host reports the clipboard outcome as a follow-up
 * message). With no prior exchange there is nothing to copy.
 */
function copyStep(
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

/** Append a host-reported outcome (e.g. a clipboard result) as a StarBot message. */
export function appendCopilotReply(
  session: CopilotSession,
  text: string,
  state: GameState,
  nowMs: number
): CopilotSession {
  return say(session, text, state, nowMs);
}

/** Read-only answers are given straight away: nothing to confirm. */
function answerNow(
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

export type { ConfirmationStatus, CopilotMessage, CopilotSession, PendingProposal };
export { formatCopilotTranscript } from './copilotTranscript';
