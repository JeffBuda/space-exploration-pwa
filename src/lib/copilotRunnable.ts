/**
 * Whether one phrase would run right now: it reads as a single, fully resolved order and the
 * planner accepts it on this state. The advice answer uses it before it offers a phrase, and the
 * plan runner uses it before each step, so the two can never disagree about what "runnable" means.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { normalizeCopilotInput } from './copilotNormalization';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

export type Runnable =
  | { readonly ok: true; readonly command: CopilotCommand; readonly plan: CopilotPlan }
  | { readonly ok: false; readonly reason: string };

function refused(reason: string): Runnable {
  return { ok: false, reason };
}

/** The command a phrase means and what the planner would do with it, or why it cannot run. */
export function resolveRunnable(utterance: string, state: GameState, nowMs?: number): Runnable {
  const normalized = normalizeCopilotInput(utterance);
  if (normalized.speechAct !== 'COMMAND') return refused(`“${utterance}” is not an order.`);
  const proposal = parseCopilotCommand(normalized.normalized, state);
  if (proposal?.command == null) {
    return refused(proposal?.rejection ?? `I could not read “${utterance}”.`);
  }
  if (proposal.rejection !== null) return refused(proposal.rejection);
  if (proposal.options.length > 0) return refused(`“${utterance}” could mean more than one thing.`);
  const plan = planCopilotCommand(proposal.command, state, nowMs);
  return plan.blocked === null
    ? { ok: true, command: proposal.command, plan }
    : refused(plan.blocked);
}
