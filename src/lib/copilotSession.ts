/**
 * Pure state machine for one Ship Co-Pilot chat session: the message history, the
 * single pending proposal, and the transcript export. Nothing here touches React,
 * the DOM or the engine's state — every step takes the session and returns the next
 * one, plus the engine actions / side effect the host (`useCopilotSession`) performs.
 *
 * Two-step flow: a recognized command becomes a pending proposal; only `confirm`
 * (button or typing yes / y / confirm / ok) re-plans it against the live state and
 * releases its actions. A clear mining order runs at once instead, after the same planner check. `cancel` drops it, and a new command replaces it.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { alwaysAsks, limitBreachOf, planPending } from './copilotPending';
import { flourishReply, matchFlourish } from './chatFlourish';
import type {
  ConfirmationStatus,
  CopilotAdvisor,
  CopilotMessage,
  CopilotSession,
  PendingProposal,
} from './copilotTypes';
import {
  normalizeCopilotInput,
  questionSubject,
  type NormalizedInput,
} from './copilotNormalization';
import type { LocalTimeContext } from './localTime';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { isLocalInfoCommand } from './copilotLocalInfoPlanner';
import { isAnswerableNow, isImmediatelyAnsweredContract } from './copilotReadOnly';
import { describeProposal, entryForLine, speechActEntry, withAudit } from './copilotAudit';
import { getCopilotActionPolicy } from './copilotActionPolicy';
import { greetingReplyFor, matchGreeting, sessionHasTimeGreeting } from './copilotGreeting';
import { matchExactLine } from './copilotExactLine';
import { confirmationModeStep, matchConfirmationRequest } from './copilotConfirmationMode';
import { speechActReply } from './copilotSpeechReplies';
import {
  EMPTY_CONVERSATION_CONTEXT,
  forgetOptions,
  liveContractList,
  liveOptions,
} from './copilotConversation';
import type { ContractListOrder } from './copilotContractIntents';
import { openElementAnswer } from './copilotElementAnswer';
import { debugRouteOf, debugStepOf, isDebugLine } from './copilotDebugStep';
import { planCompoundRequest } from './copilotCompound';
import { compoundStep } from './copilotCompoundStep';
import { adviceStep, NO_ADVISOR } from './copilotAdviceStep';
import { answerNow, contextualStep, copyStep, orderStep, planOutputs } from './copilotRunSteps';
import { resolveConversationReferences, type ReferenceOutcome } from './copilotReferences';
import {
  append,
  idle,
  mark,
  propose,
  reminder,
  rememberParse,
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
  confirmations: true,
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
  const plan = planPending(pending, state, nowMs);
  const limitBreach = limitBreachOf(pending, state);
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
      ...(plan.reply.quickPrompts === undefined ? {} : { quickPrompts: plan.reply.quickPrompts }),
    },
    state,
    nowMs
  );
  return { session: reply, ...planOutputs(plan) };
}

/** Handle one typed line; `drawUnit` and the local-time clock are injected for determinism. */
export function submitCopilotInput(
  session: CopilotSession,
  rawInput: string,
  state: GameState,
  nowMs: number,
  drawUnit: () => number,
  advisor: CopilotAdvisor = NO_ADVISOR,
  localTime: LocalTimeContext | null = null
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

  const greeting = matchGreeting(input);
  if (greeting) {
    const asked = append(session, { role: 'user', text: input }, state, nowMs);
    const reply = greetingReplyFor(greeting, localTime, sessionHasTimeGreeting(session.messages));
    return idle(say(asked, reply + reminder(asked), state, nowMs));
  }

  const request = matchConfirmationRequest(input);
  if (request) return confirmationModeStep(session, input, request, state, nowMs);

  if (session.pending === null && isCancelOfOpenChoice(input, session, state)) {
    const asked = append(
      withoutOptions(session),
      { role: 'user', text: input, interpretation: 'cancel' },
      state,
      nowMs
    );
    return idle(say(asked, 'Cancelled.', state, nowMs));
  }

  return autoConfirmed(session, referenceStep(session, input, state, nowMs, advisor), state, nowMs);
}

/** With confirmations off, a proposal the line just made runs at once — except those that ALWAYS confirm. */
function autoConfirmed(
  before: CopilotSession,
  step: CopilotStep,
  state: GameState,
  nowMs: number
): CopilotStep {
  const pending = step.session.pending;
  const made = pending !== null && pending !== before.pending;
  if (before.confirmations || !made || alwaysAsks(pending.command)) return step;
  return confirmPending(step.session, state, nowMs);
}

/** A "no" or "cancel" with an open list of options drops that list, as it drops a proposal. */
function isCancelOfOpenChoice(input: string, session: CopilotSession, state: GameState): boolean {
  return parseConfirmation(input) === 'cancel' && liveOptions(session.context, state).length > 0;
}

/** Resolve references first, then run the line; a one-word element answers an open question. */
function referenceStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const route =
    debugRouteOf(input, session) ??
    (matchExactLine(input) === null ? null : input) ??
    openElementAnswer(input, session.context, state);
  if (route !== null) return runText(withoutOptions(session), input, route, state, nowMs, advisor);
  const contextual = contextualStep(session, input, state, nowMs);
  if (contextual !== null) return contextual;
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

/** Run one line, which may be a rewritten follow-up (`input` typed, `text` parsed). */
function runText(
  session: CopilotSession,
  input: string,
  text: string,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const debug = isDebugLine(text);
  const compound = debug ? null : planCompoundRequest(text, state, nowMs);
  if (compound) return compoundStep(session, input, text, compound, state, nowMs);
  const normalized = normalizeCopilotInput(text);
  const onboarding = debug || detectOnboardingCommand(text) !== null;

  // Questions, suggestions, negations and conditionals are unsafe speech acts:
  // they are answered or clarified, never turned into a mutation proposal.
  // Onboarding questions are read-only and keep going through the parser.
  if (!onboarding && normalized.speechAct !== 'COMMAND' && normalized.speechAct !== 'UNKNOWN') {
    return speechActStep(session, input, text, normalized, state, nowMs, advisor);
  }
  // Parse the text as typed (the analysis normalizes internally) so replies and the
  // StarBot log can quote the player's words in their original case.
  const proposal = parseCopilotCommand(text, state, contractOrderOf(session, state));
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
  // A timing question is read as typed: dropping "can you" from "can you tell me when we arrive"
  // would leave "tell me when we arrive", which reads as an order to wait.
  const questionLine = normalized.timeQuestion ? text : normalized.normalized;
  const proposal =
    normalized.speechAct === 'QUESTION' ? parseQuestion(questionLine, session, state) : null;
  if (proposal && isAnswerableNow(proposal, state)) {
    return parsedStep(session, input, text, proposal, true, state, nowMs, advisor);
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
  const reply = speechActReply(normalized, text, proposal, state);
  const entry = speechActEntry(proposal, input, normalized.speechAct, state, nowMs);
  return withAudit(idle(say(asked, reply + reminder(asked), state, nowMs)), entry);
}

/**
 * What a question asks. The question as typed is read first, because a contract question ("can I
 * accept contract 1?") is answered as a check. Otherwise the command inside the question
 * ("can I mine iron?" asks about "mine iron") is what the reply says is possible.
 */
function parseQuestion(
  question: string,
  session: CopilotSession,
  state: GameState
): ParsedCopilotProposal | null {
  const order = contractOrderOf(session, state);
  const asked = parseCopilotCommand(question, state, order);
  if (asked && isAnswerableNow(asked, state)) return asked;
  return parseCopilotCommand(questionSubject(question), state, order) ?? asked;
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
  const entry = entryForLine(proposal, input, state, nowMs);
  if (!proposal) {
    return withAudit(
      idle(say(asked, unparsedReply(text, state) + reminder(asked), state, nowMs)),
      entry
    );
  }
  const { command } = proposal;
  if (command === null) {
    return withAudit(
      idle(say(asked, (proposal.rejection ?? '') + reminder(asked), state, nowMs)),
      entry
    );
  }
  const debugStep = debugStepOf(asked, text, command, state, nowMs);
  if (debugStep !== null) return withAudit(debugStep, entry);
  const policy = getCopilotActionPolicy(proposal, session.confirmations);
  if (policy === 'not-executable') {
    const blocked = failureText('blocked_by_game_state', proposal.rejection ?? '', state);
    return withAudit(idle(say(asked, blocked + reminder(asked), state, nowMs)), entry);
  }
  if (command.kind === 'export') {
    return withAudit(copyStep(session, asked, text, command, state, nowMs), entry);
  }
  if (command.kind === 'advice') {
    return withAudit(adviceStep(asked, text, command, state, nowMs, advisor), entry);
  }
  if (
    answersQuestion ||
    policy === 'read-only' ||
    isLocalInfoCommand(command) ||
    isImmediatelyAnsweredContract(command)
  ) {
    return withAudit(answerNow(asked, text, command, state, nowMs), entry);
  }
  if (policy === 'execute-without-confirmation') {
    return withAudit(orderStep(session, asked, text, proposal, state, nowMs), entry);
  }
  const offer = { command, summary: proposal.summary, note: proposal.note };
  return withAudit(idle(propose(asked, text, offer, state, nowMs)), entry);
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

export type { ConfirmationStatus, CopilotMessage, CopilotSession, PendingProposal };
export { formatCopilotTranscript } from './copilotTranscript';
