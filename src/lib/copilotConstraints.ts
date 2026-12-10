/**
 * Constraints and conditions for compound Ship Co-Pilot requests. Each rule is
 * deterministic and reads the live state: a spending limit is compared with the real
 * purchase total, and an "if I have enough" condition holds only when the planner of the
 * gated command accepts it. Nothing here estimates a cost or guesses a condition.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatCredits } from '@/lib/game';
import { buyTotalCredits } from './copilotFlightPlanner';
import type { CopilotCommand } from './copilotTypes';

const SPEND_LIMIT =
  /^(?:(?:do not|don't|dont) spend (?:more than|over|above)|(?:keep (?:it |the total )?|stay )?(?:under|below|within)|at most|no more than|not more than)\s+(\d+)(?:\s+(?:credits?|cr))?$/;

/** The spending limit a clause states, in credits, or null when it states none. */
export function parseSpendLimit(clause: string): number | null {
  const amount = SPEND_LIMIT.exec(clause.trim().toLowerCase())?.[1];
  return amount === undefined ? null : Number.parseInt(amount, 10);
}

const ENOUGH_ENERGY = /^(?:i|we) (?:have|got|still have) enough(?: (?:energy|fuel|power))?$/;

/** "if I have enough" is the only condition the planner can check, against Energy. */
export function isEnoughEnergyCondition(condition: string): boolean {
  return ENOUGH_ENERGY.test(condition.trim().toLowerCase());
}

/** The commands whose planner refuses them when Energy is short, so they can carry the check. */
const ENERGY_GATED_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set(['warp', 'scan']);

export function isEnergyGated(command: CopilotCommand): boolean {
  return ENERGY_GATED_KINDS.has(command.kind);
}

/** Why a purchase goes over the spending limit, or null when it fits or is not a purchase. */
export function spendLimitBreach(
  command: CopilotCommand,
  maxCredits: number,
  state: GameState
): string | null {
  const total = buyTotalCredits(command, state);
  if (total === null || total <= maxCredits) return null;
  return `That costs ${formatCredits(total)} CR, over your limit of ${formatCredits(maxCredits)} CR.`;
}
