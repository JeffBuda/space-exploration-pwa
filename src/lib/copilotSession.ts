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
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { isOnboardingCommand } from './copilotOnboardingPlanner';
import { flourishReply, matchFlourish } from './chatFlourish';
import type { CopilotCard, CopilotCommand, CopilotEffect } from './copilotTypes';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import {
  copilotFallbackText,
  parseConfirmation,
  parseCopilotCommand,
  type ParsedCopilotProposal,
} from './shipCopilotParser';

export type ConfirmationStatus =
  'none' | 'pending' | 'confirmed' | 'cancelled' | 'replaced' | 'blocked';

export interface CopilotMessage {
  readonly id: number;
  readonly role: 'user' | 'copilot';
  readonly text: string;
  readonly timestampMs: number;
  /** Game context when the message was written (transcript only). */
  readonly gamePhase: GamePhase;
  readonly locationId: string;
  /** How the Co-Pilot read a user message (transcript only). */
  readonly interpretation?: string;
  /** Lifecycle of the proposal a Co-Pilot message carries; `none` for everything else. */
  readonly confirmation: ConfirmationStatus;
  readonly card?: CopilotCard;
  /** Show a `[View on Map]` chip on this reply. */
  readonly viewOnMap?: boolean;
}

/** The one proposal waiting for the player's yes / no. */
export interface PendingProposal {
  readonly messageId: number;
  readonly command: CopilotCommand;
  readonly summary: string;
}

export interface CopilotSession {
  readonly messages: readonly CopilotMessage[];
  readonly pending: PendingProposal | null;
}

export const EMPTY_COPILOT_SESSION: CopilotSession = { messages: [], pending: null };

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
  command: CopilotCommand,
  proposal: ParsedCopilotProposal,
  state: GameState,
  nowMs: number
): CopilotSession {
  const replaced = session.pending ? mark(session, session.pending.messageId, 'replaced') : session;
  const messageId = replaced.messages.length;
  const text = proposalText(proposal.summary, proposal.note);
  const next = append(replaced, { role: 'copilot', text, confirmation: 'pending' }, state, nowMs);
  return { ...next, pending: { messageId, command, summary: proposal.summary } };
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

  const normalized = normalizeCopilotInput(input);
  const onboarding = detectOnboardingCommand(input) !== null;

  // Questions, suggestions, negations and conditionals are unsafe speech acts:
  // they are answered or clarified, never turned into a mutation proposal.
  // Onboarding questions are read-only and keep going through the parser.
  if (!onboarding && normalized.speechAct !== 'COMMAND' && normalized.speechAct !== 'UNKNOWN') {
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

  const proposal = parseCopilotCommand(normalized.normalized, state);
  const interpretation = proposal ? describeProposal(proposal) : undefined;
  const asked = append(session, { role: 'user', text: input, interpretation }, state, nowMs);
  if (!proposal) {
    return idle(say(asked, copilotFallbackText() + reminder(asked), state, nowMs));
  }
  if (proposal.command === null || proposal.rejection !== null) {
    return idle(say(asked, (proposal.rejection ?? '') + reminder(asked), state, nowMs));
  }
  if (isOnboardingCommand(proposal.command)) {
    // Read-only questions are answered straight away: nothing to confirm.
    const plan = planCopilotCommand(proposal.command, state);
    return idle(say(asked, plan.reply.text, state, nowMs));
  }
  return idle(propose(asked, proposal.command, proposal, state, nowMs));
}

// ── Transcript ───────────────────────────────────────────────────────────────

function formatMessage(message: CopilotMessage): string[] {
  const who = message.role === 'user' ? 'USER' : 'CO-PILOT';
  const context = `${message.gamePhase} @ ${message.locationId}`;
  const status = message.confirmation === 'none' ? '' : ` | confirmation: ${message.confirmation}`;
  const header = `[${new Date(message.timestampMs).toISOString()}] ${who} | ${context}${status}`;
  const body = message.text.split('\n').map((line) => `  ${line}`);
  const parsed = message.interpretation ? [`  parsed: ${message.interpretation}`] : [];
  const card = (message.card?.rows ?? []).map((row) => `  - ${row.label}: ${row.value}`);
  return [header, ...body, ...parsed, ...card];
}

/** Plain-text transcript: timestamps, phase, location, raw input, parse, confirmation, reply. */
export function formatCopilotTranscript(
  session: CopilotSession,
  meta: { readonly seed: string; readonly exportedAtMs: number }
): string {
  const head = [
    'Ship Co-Pilot session transcript',
    `Seed: ${meta.seed}`,
    `Exported: ${new Date(meta.exportedAtMs).toISOString()}`,
    `Messages: ${session.messages.length}`,
    '='.repeat(40),
  ];
  return [...head, ...session.messages.flatMap(formatMessage)].join('\n');
}
