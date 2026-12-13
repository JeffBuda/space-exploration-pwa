/**
 * Writes one compound request into the chat: its answers and notes in the order typed, and
 * its one change, if any, as the pending proposal. A compound line never dispatches an
 * action on its own. Confirmation still goes through the session's yes / no.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { CompoundEntry, CompoundPlan } from './copilotCompound';
import {
  append,
  idle,
  propose,
  rememberParse,
  replyWith,
  say,
  type CopilotStep,
} from './copilotChatMessages';
import type { CopilotSession } from './copilotTypes';

export function compoundStep(
  session: CopilotSession,
  input: string,
  text: string,
  plan: CompoundPlan,
  state: GameState,
  nowMs: number
): CopilotStep {
  const learned = rememberParse(session, text, plan.options, state);
  const asked = append(
    learned,
    { role: 'user', text: input, interpretation: plan.interpretation },
    state,
    nowMs
  );
  const written = plan.entries.reduce(
    (current, entry) => writeEntry(current, entry, text, state, nowMs),
    asked
  );
  return { ...idle(written), auditEntries: plan.audit };
}

function writeEntry(
  session: CopilotSession,
  entry: CompoundEntry,
  text: string,
  state: GameState,
  nowMs: number
): CopilotSession {
  if (entry.kind === 'note') return say(session, entry.text, state, nowMs);
  if (entry.kind === 'proposal') return propose(session, text, entry, state, nowMs);
  return replyWith(session, entry.reply, entry.command, text, state, nowMs);
}
