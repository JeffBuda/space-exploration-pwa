/**
 * Writes one compound request into the chat: its answers and notes merged into a single
 * bubble in the order typed, and its one change, if any, as the pending proposal. A
 * compound line never dispatches an action on its own. Confirmation still goes through
 * the session's yes / no.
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
import type { CopilotReply, CopilotSession } from './copilotTypes';

type AnswerEntry = Extract<CompoundEntry, { kind: 'answer' | 'note' }>;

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
  let written = asked;
  let group: AnswerEntry[] = [];
  const flush = (): void => {
    written = mergeGroup(written, group, text, state, nowMs);
    group = [];
  };
  for (const entry of plan.entries) {
    if (entry.kind === 'proposal') {
      flush();
      written = propose(written, text, entry, state, nowMs);
    } else {
      group.push(entry);
    }
  }
  flush();
  return { ...idle(written), auditEntries: plan.audit };
}

function entryText(entry: AnswerEntry): string {
  return entry.kind === 'note' ? entry.text : entry.reply.text;
}

function writeSingle(
  session: CopilotSession,
  entry: AnswerEntry,
  text: string,
  state: GameState,
  nowMs: number
): CopilotSession {
  if (entry.kind === 'note') return say(session, entry.text, state, nowMs);
  return replyWith(session, entry.reply, entry.command, text, state, nowMs);
}

/** Merge a run of answers/notes into one bubble; a card survives only when one entry has it. */
function mergeGroup(
  session: CopilotSession,
  group: readonly AnswerEntry[],
  text: string,
  state: GameState,
  nowMs: number
): CopilotSession {
  if (group.length === 0) return session;
  if (group.length === 1) return writeSingle(session, group[0], text, state, nowMs);
  const merged = group.map(entryText).join('\n');
  const answers = group.filter(
    (entry): entry is Extract<CompoundEntry, { kind: 'answer' }> => entry.kind === 'answer'
  );
  const cards = answers.flatMap((answer) => (answer.reply.card ? [answer.reply.card] : []));
  const prompts = answers.flatMap((answer) =>
    answer.reply.quickPrompts ? [answer.reply.quickPrompts] : []
  );
  const last = answers.at(-1);
  if (last === undefined) return say(session, merged, state, nowMs);
  const reply: CopilotReply = {
    text: merged,
    ...(cards.length === 1 ? { card: cards[0] } : {}),
    ...(prompts.length > 0 ? { quickPrompts: prompts.at(-1) } : {}),
  };
  return replyWith(session, reply, last.command, text, state, nowMs);
}
