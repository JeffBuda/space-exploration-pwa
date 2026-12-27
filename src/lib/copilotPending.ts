/**
 * What a pending proposal does when it is answered: a plan replays its steps, any other command is
 * planned as typed. Kept apart from the session machine, which only decides when to ask.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { spendLimitBreach } from './copilotConstraints';
import { planCopilotCommand } from './copilotPlanner';
import { planPlanRun } from './copilotPlanRun';
import type { CopilotPlan, PendingProposal } from './copilotTypes';

/** What the pending proposal would do now. */
export function planPending(
  pending: PendingProposal,
  state: GameState,
  nowMs: number
): CopilotPlan {
  return pending.command.kind === 'plan_run'
    ? planPlanRun(pending.command, state, nowMs)
    : planCopilotCommand(pending.command, state, nowMs);
}

/** Why a spending limit set with the proposal no longer holds, or null. A plan holds no purchase. */
export function limitBreachOf(pending: PendingProposal, state: GameState): string | null {
  if (pending.maxCredits === undefined || pending.command.kind === 'plan_run') return null;
  return spendLimitBreach(pending.command, pending.maxCredits, state);
}

/** Probe launches and plans ask even with confirmations off: the player must hear what they do. */
export function alwaysAsks(command: PendingProposal['command']): boolean {
  return command.kind === 'probe' || command.kind === 'plan_run';
}
