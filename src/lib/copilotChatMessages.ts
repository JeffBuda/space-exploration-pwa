/**
 * The steps every Ship Co-Pilot reply is built from: append a message, mark a proposal,
 * offer a change, post a reply, and remember what a line named. Pure: each step takes the
 * session and returns the next one, so the session machine and the compound steps share
 * one way of writing the transcript.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import {
  liveContractList,
  rememberContractClarification,
  rememberContractList,
  rememberEntities,
  rememberOptions,
  rememberTurn,
  type ConversationOption,
} from './copilotConversation';
import { displayedContractIds } from './copilotContractPlanner';
import type { ContractClarificationDraft } from './copilotContractIntents';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { turnFor } from './copilotReadOnly';
import type {
  ConfirmationStatus,
  CopilotCommand,
  CopilotEffect,
  CopilotMessage,
  CopilotReply,
  CopilotSession,
} from './copilotTypes';

/** The next session plus what the host must now do. */
export interface CopilotStep {
  readonly session: CopilotSession;
  readonly actions: readonly GameAction[];
  readonly effect: CopilotEffect | null;
}

type MessageDraft = Pick<CopilotMessage, 'role' | 'text'> &
  Partial<
    Pick<CopilotMessage, 'interpretation' | 'confirmation' | 'card' | 'viewOnMap' | 'quickPrompts'>
  >;

/** A change the player may confirm: what it does, the note on it, and any spending limit. */
export interface Offer {
  readonly command: CopilotCommand;
  readonly summary: string;
  readonly note: string | null;
  readonly maxCredits?: number;
}

export function append(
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

export function mark(session: CopilotSession, id: number, confirmation: ConfirmationStatus) {
  return {
    ...session,
    messages: session.messages.map((m) => (m.id === id ? { ...m, confirmation } : m)),
  };
}

export const idle = (session: CopilotSession): CopilotStep => ({
  session,
  actions: [],
  effect: null,
});

export const say = (session: CopilotSession, text: string, state: GameState, nowMs: number) =>
  append(session, { role: 'copilot', text }, state, nowMs);

/** The proposal prompt, plus the auto-correction note when a typo was matched. */
function proposalText(summary: string, note: string | null): string {
  const prompt = `I understood: **${summary}**. Proceed?`;
  return note
    ? `${prompt}
${note}`
    : prompt;
}

export function reminder(session: CopilotSession): string {
  return session.pending
    ? `\nStill waiting on: **${session.pending.summary}**. Confirm or Cancel?`
    : '';
}

/** Offer a change as the one pending proposal. The offer it replaces is marked replaced. */
export function propose(
  session: CopilotSession,
  text: string,
  offer: Offer,
  state: GameState,
  nowMs: number
): CopilotSession {
  const replaced = session.pending ? mark(session, session.pending.messageId, 'replaced') : session;
  const messageId = replaced.messages.length;
  const reply = proposalText(offer.summary, offer.note);
  const next = append(
    replaced,
    { role: 'copilot', text: reply, confirmation: 'pending' },
    state,
    nowMs
  );
  return {
    ...next,
    pending: {
      messageId,
      command: offer.command,
      summary: offer.summary,
      maxCredits: offer.maxCredits,
    },
    context: rememberTurn(next.context, turnFor(offer.command, text)),
  };
}

/** Post a reply, and remember the turn so a follow-up can refer to it. */
export function replyWith(
  session: CopilotSession,
  reply: CopilotReply,
  command: CopilotCommand,
  text: string,
  state: GameState,
  nowMs: number
): CopilotSession {
  const posted = append(
    session,
    {
      role: 'copilot',
      text: reply.text,
      card: reply.card,
      viewOnMap: reply.viewOnMap,
      ...(reply.quickPrompts === undefined ? {} : { quickPrompts: reply.quickPrompts }),
    },
    state,
    nowMs
  );
  return { ...posted, context: rememberTurn(posted.context, turnFor(command, text)) };
}

/** What a parse decided about contracts: the command shown and any pick still owed. */
export interface ParsedContractMemory {
  readonly command: CopilotCommand | null;
  readonly clarification?: ContractClarificationDraft;
}

/** Remember the entities a line named, and the options of any name it could not settle. */
export function rememberParse(
  session: CopilotSession,
  text: string,
  options: readonly ConversationOption[],
  state: GameState,
  parsed?: ParsedContractMemory
): CopilotSession {
  const entities = rememberEntities(
    session.context,
    extractCopilotEntities(text, state).entities,
    state
  );
  let context = rememberOptions(entities, options, state);
  if (parsed === undefined) return { ...session, context };
  context =
    parsed.clarification === undefined
      ? { ...context, contractClarification: null }
      : rememberContractClarification(context, parsed.clarification, state);
  const listed =
    parsed.command?.kind === 'contracts_available' || parsed.command?.kind === 'contracts_active'
      ? parsed.command
      : null;
  const shown = listed === null ? null : displayedContractIds(listed, state);
  if (shown !== null && parsed.command !== null) {
    const previous = liveContractList(session.context, state);
    context = rememberContractList(
      context,
      parsed.command.kind === 'contracts_available'
        ? {
            availableIds: shown,
            activeIds: previous?.activeIds ?? [],
            lastKind: 'available',
          }
        : {
            availableIds: previous?.availableIds ?? [],
            activeIds: shown,
            lastKind: 'active',
          },
      state
    );
  }
  return { ...session, context };
}
