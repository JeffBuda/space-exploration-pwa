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
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { isOnboardingCommand } from './copilotOnboardingPlanner';
import { flourishReply, matchFlourish } from './chatFlourish';
import type {
  ConfirmationStatus,
  CopilotCommand,
  CopilotEffect,
  CopilotMessage,
  CopilotPlan,
  CopilotSession,
  PendingProposal,
} from './copilotTypes';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { isReadOnlyCommand, takesNamedTarget, turnFor } from './copilotReadOnly';
import { extractCopilotEntities } from './copilotEntityExtractor';
import {
  EMPTY_CONVERSATION_CONTEXT,
  forgetOptions,
  isReferableType,
  rememberEntities,
  rememberOptions,
  rememberTurn,
} from './copilotConversation';
import { resolveConversationReferences, type ReferenceOutcome } from './copilotReferences';
import {
  copilotFallbackText,
  parseConfirmation,
  parseCopilotCommand,
  type ParsedCopilotProposal,
} from './shipCopilotParser';

export const EMPTY_COPILOT_SESSION: CopilotSession = {
  messages: [],
  pending: null,
  context: EMPTY_CONVERSATION_CONTEXT,
};

/** The next session plus what the host must now do. */
export interface CopilotStep {
  readonly session: CopilotSession;
  readonly actions: readonly GameAction[];
  readonly effect: CopilotEffect | null;
}

type MessageDraft = Pick<CopilotMessage, 'role' | 'text'> &
  Partial<Pick<CopilotMessage, 'interpretation' | 'confirmation' | 'card' | 'viewOnMap'>>;

function append(
  session: CopilotSession,
  draft: MessageDraft,
  state: GameState,
  nowMs: number
): CopilotSession {
  const message: CopilotMessage = {
    confirmation: 'none',
    ...draft,
    id: session.messages.length,
    timestampMs: nowMs,
    gamePhase: state.gamePhase,
    locationId: state.currentLocationId,
  };
  return { ...session, messages: [...session.messages, message] };
}

function mark(session: CopilotSession, id: number, confirmation: ConfirmationStatus) {
  return {
    ...session,
    messages: session.messages.map((m) => (m.id === id ? { ...m, confirmation } : m)),
  };
}

const idle = (session: CopilotSession): CopilotStep => ({ session, actions: [], effect: null });

const say = (session: CopilotSession, text: string, state: GameState, nowMs: number) =>
  append(session, { role: 'copilot', text }, state, nowMs);

/** The proposal prompt, plus the auto-correction note when a typo was matched. */
function proposalText(summary: string, note: string | null): string {
  const prompt = `I understood: **${summary}**. Proceed?`;
  return note
    ? `${prompt}
${note}`
    : prompt;
}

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
  const marked = mark(
    { ...session, pending: null },
    pending.messageId,
    plan.blocked ? 'blocked' : 'confirmed'
  );
  if (plan.blocked) {
    return idle(say(marked, `I can't do that now. ${plan.blocked}`, state, nowMs));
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

function propose(
  session: CopilotSession,
  text: string,
  command: CopilotCommand,
  proposal: ParsedCopilotProposal,
  state: GameState,
  nowMs: number
): CopilotSession {
  const replaced = session.pending ? mark(session, session.pending.messageId, 'replaced') : session;
  const messageId = replaced.messages.length;
  const reply = proposalText(proposal.summary, proposal.note);
  const next = append(
    replaced,
    { role: 'copilot', text: reply, confirmation: 'pending' },
    state,
    nowMs
  );
  return {
    ...next,
    pending: { messageId, command, summary: proposal.summary },
    context: rememberTurn(next.context, turnFor(command, text)),
  };
}

function reminder(session: CopilotSession): string {
  return session.pending
    ? `\nStill waiting on: **${session.pending.summary}**. Confirm or Cancel?`
    : '';
}

/** Deterministic reply for an unsafe speech act: acknowledged, never executed. */
function replyForSpeechAct(normalized: NormalizedInput): string {
  switch (normalized.speechAct) {
    case 'NEGATED_COMMAND':
      return "Okay — I won't do that. Tell me what you would like instead.";
    case 'QUESTION':
      return "That's a question, not a command. Tell me what to do — I'll ask you to confirm before anything changes.";
    case 'SUGGESTION':
      return 'That sounds like a suggestion. Shall I do it? Say yes to confirm.';
    case 'CONDITIONAL':
      return "I can't act on 'if'. Tell me what you want, and I'll propose it first.";
    case 'COMMAND':
    case 'UNKNOWN':
      return copilotFallbackText();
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
  drawUnit: () => number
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

  return referenceStep(session, input, state, nowMs);
}

/** Resolve follow-up references first, then run the line through the same gates as before. */
function referenceStep(
  session: CopilotSession,
  input: string,
  state: GameState,
  nowMs: number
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
    return runText(withoutOptions(session), input, input, state, nowMs);
  const base = outcome.keepsOptions ? session : withoutOptions(session);
  return withEcho(runText(base, input, outcome.text, state, nowMs), outcome.echo);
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
  nowMs: number
): CopilotStep {
  const normalized = normalizeCopilotInput(text);
  const onboarding = detectOnboardingCommand(text) !== null;

  // Questions, suggestions, negations and conditionals are unsafe speech acts:
  // they are answered or clarified, never turned into a mutation proposal.
  // Onboarding questions are read-only and keep going through the parser.
  if (!onboarding && normalized.speechAct !== 'COMMAND' && normalized.speechAct !== 'UNKNOWN') {
    return speechActStep(session, input, text, normalized, state, nowMs);
  }
  return parsedStep(
    session,
    input,
    text,
    parseCopilotCommand(normalized.normalized, state),
    false,
    state,
    nowMs
  );
}

/** A question is answered at once only when it names a read-only command that changes nothing. */
function speechActStep(
  session: CopilotSession,
  input: string,
  text: string,
  normalized: NormalizedInput,
  state: GameState,
  nowMs: number
): CopilotStep {
  if (normalized.speechAct === 'QUESTION') {
    const proposal = parseCopilotCommand(normalized.normalized, state);
    if (proposal && isAnswerableNow(proposal, state)) {
      return parsedStep(session, input, text, proposal, true, state, nowMs);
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
  return idle(say(asked, replyForSpeechAct(normalized) + reminder(asked), state, nowMs));
}

/**
 * A question is answered only when its command is read-only, changes nothing, and uses
 * the target the question names. "Where is Kepler?" must not be answered as "where am I".
 */
function isAnswerableNow(proposal: ParsedCopilotProposal, state: GameState): boolean {
  const { command } = proposal;
  if (command === null || proposal.rejection !== null || !isReadOnlyCommand(command)) return false;
  const namesTarget = proposal.entities.some((entity) => isReferableType(entity.type));
  if (namesTarget && !takesNamedTarget(command)) return false;
  const plan = planCopilotCommand(command, state);
  return plan.blocked === null && plan.actions.length === 0;
}

/** Remember what the line named, then answer it, propose it, or refuse it. */
function parsedStep(
  session: CopilotSession,
  input: string,
  text: string,
  proposal: ParsedCopilotProposal | null,
  answersQuestion: boolean,
  state: GameState,
  nowMs: number
): CopilotStep {
  const learned = rememberParse(session, text, proposal, state);
  const interpretation = proposal ? describeProposal(proposal) : undefined;
  const asked = append(learned, { role: 'user', text: input, interpretation }, state, nowMs);
  if (!proposal) {
    return idle(say(asked, copilotFallbackText() + reminder(asked), state, nowMs));
  }
  if (proposal.command === null || proposal.rejection !== null) {
    return idle(say(asked, (proposal.rejection ?? '') + reminder(asked), state, nowMs));
  }
  if (answersQuestion || isOnboardingCommand(proposal.command)) {
    return answerNow(asked, text, proposal.command, state, nowMs);
  }
  return idle(propose(asked, text, proposal.command, proposal, state, nowMs));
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
  const reply = append(
    session,
    {
      role: 'copilot',
      text: plan.reply.text,
      card: plan.reply.card,
      viewOnMap: plan.reply.viewOnMap,
    },
    state,
    nowMs
  );
  return {
    session: { ...reply, context: rememberTurn(reply.context, turnFor(command, text)) },
    actions: plan.actions,
    effect: plan.effect,
  };
}

function rememberParse(
  session: CopilotSession,
  text: string,
  proposal: ParsedCopilotProposal | null,
  state: GameState
): CopilotSession {
  const entities = rememberEntities(
    session.context,
    extractCopilotEntities(text, state).entities,
    state
  );
  const context = rememberOptions(entities, proposal?.options ?? [], state);
  return { ...session, context };
}

export type { ConfirmationStatus, CopilotMessage, CopilotSession, PendingProposal };
export { formatCopilotTranscript } from './copilotTranscript';
