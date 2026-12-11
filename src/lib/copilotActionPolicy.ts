/**
 * How a parsed line may run: answered, executed at once, confirmed first, clarified, or
 * refused. The session asks this one function, so confirmation is decided in one place and
 * never from the raw text. Pure: the parser and the planner have already validated the line.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { isReadOnlyCommand } from './copilotReadOnly';
import type { ParsedCopilotProposal } from './shipCopilotParser';
import type { CopilotCommand } from './copilotTypes';

export type CopilotActionPolicy =
  | 'read-only'
  | 'execute-without-confirmation'
  | 'requires-confirmation'
  | 'clarification-required'
  | 'not-executable';

/** The only change a player may order without a confirm step. It still passes the planner. */
const DIRECT_CHANGE_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set(['mine']);

/** True for a change that runs at once when it is ordered alone, with no confirm step. */
export function runsWithoutConfirmation(command: CopilotCommand): boolean {
  return DIRECT_CHANGE_KINDS.has(command.kind);
}

/** A read-only command with an effect (a file download, a clipboard copy) still asks first. */
export function getCopilotActionPolicy(
  proposal: ParsedCopilotProposal,
  state: GameState
): CopilotActionPolicy {
  const { command } = proposal;
  if (command === null) return 'clarification-required';
  if (proposal.rejection !== null) return 'not-executable';
  if (isReadOnlyCommand(command)) {
    return planCopilotCommand(command, state).effect === null
      ? 'read-only'
      : 'requires-confirmation';
  }
  return runsWithoutConfirmation(command)
    ? 'execute-without-confirmation'
    : 'requires-confirmation';
}
