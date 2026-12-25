/**
 * How a parsed line may run: answered, executed at once, confirmed first, clarified, or
 * refused. The session asks this one function, so confirmation is decided in one place and
 * never from the raw text. Pure: the parser and the planner have already validated the line.
 */
import { isReadOnlyCommand } from './copilotReadOnly';
import type { ParsedCopilotProposal } from './shipCopilotParser';
import type { CopilotCommand } from './copilotTypes';

export type CopilotActionPolicy =
  | 'read-only'
  | 'execute-without-confirmation'
  | 'requires-confirmation'
  | 'clarification-required'
  | 'not-executable';

/**
 * The changes a player may order without a confirm step. Each is harmless or undone by its pair
 * (select and deselect or undo, dock and undock), so asking "Proceed?" would only slow the player down.
 * Every one still passes the planner first.
 */
const DIRECT_CHANGE_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'mine',
  'select',
  'deselect',
  'undo',
  'new_course',
  'scan',
  'scan_frontier',
  'orbit',
  'wait',
  'roll',
  'acknowledge_result',
  'port',
  'market',
  'bank_open',
  'bank_leave',
  'undock',
  'contract_complete',
  'clear_chat',
  'pybot_orders',
  'pybot_pause',
  'pybot_resume',
  'debug_move',
]);

/**
 * How a parsed line runs. A read never asks, even when it saves a file. Probe launches ALWAYS
 * require 2-step confirmation (even when `confirmations` is toggled off) so silent bearing
 * fallbacks are always surfaced to the captain before committing the probe. With `confirmations`
 * off, other changes run at once. A change whose verb or target was read through a typo
 * correction always asks (while confirmations are on), so the player sees the correction first.
 * Quitting AutoPylot always asks too, like the HUD's OK / Cancel, because it ends a running script.
 */
export function getCopilotActionPolicy(
  proposal: ParsedCopilotProposal,
  confirmations = true
): CopilotActionPolicy {
  const { command } = proposal;
  if (command === null) return 'clarification-required';
  if (proposal.rejection !== null) return 'not-executable';
  if (isReadOnlyCommand(command)) return 'read-only';
  if (command.kind === 'probe' || command.kind === 'pybot_deactivate') {
    return 'requires-confirmation';
  }
  if (proposal.verbCorrection && confirmations) return 'requires-confirmation';
  // A target found only through a typo correction ("orbit Hwking c-1") asks first,
  // so the player sees the corrected name before anything changes.
  if (proposal.audit?.resolvedVia === 'typo' && confirmations) return 'requires-confirmation';
  return DIRECT_CHANGE_KINDS.has(command.kind) || !confirmations
    ? 'execute-without-confirmation'
    : 'requires-confirmation';
}
