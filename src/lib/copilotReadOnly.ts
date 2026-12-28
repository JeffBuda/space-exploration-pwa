/**
 * Which commands only read the game. A read-only command may be answered at once and may
 * be repeated with "again"; a command that changes the ship never repeats on its own.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { isOnboardingCommand } from './copilotOnboardingPlanner';
import { planCopilotCommand } from './copilotPlanner';
import { intentsForCommand } from './copilotIntentCatalog';
import { isReferableType, type LastTurn } from './copilotConversation';
import type { CopilotCommand, ParsedCopilotProposal } from './copilotTypes';

export function isReadOnlyCommand(command: CopilotCommand): boolean {
  if (isOnboardingCommand(command)) return true;
  const intents = intentsForCommand(command.kind);
  return intents.length > 0 && intents.every((intent) => intent.readOnly);
}

/**
 * A question is answered at once only when it names a read-only command that changes nothing,
 * and uses the target the question names. "Where is Kepler?" must not be answered as "where am I".
 */
export function isAnswerableNow(proposal: ParsedCopilotProposal, state: GameState): boolean {
  const { command } = proposal;
  if (command === null || proposal.rejection !== null || !isReadOnlyCommand(command)) return false;
  if (isOnboardingCommand(command)) return true;
  const entities = proposal.clauseAnalysis?.extracted.entities ?? proposal.entities;
  const namesTarget = entities.some((entity) => isReferableType(entity.type));
  if (namesTarget && !takesNamedTarget(command) && !readsFixedWords(command)) return false;
  const plan = planCopilotCommand(command, state);
  return plan.blocked === null && plan.actions.length === 0 && plan.effect === null;
}

const TARGETED_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'info',
  'scan_frontier',
  'body_info',
  'element_price',
  'inspect',
  'select',
  'deselect',
  'orbit',
  'mine',
  'buy',
  'sell',
  'contracts_available',
  'contract_info',
  'contract_accept',
  'contract_complete',
  'contract_accept_check',
  'contract_complete_check',
]);

/** Contract reads reply at once; accept/turn-in still go through confirmation. */
const IMMEDIATE_CONTRACT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'contracts_available',
  'contracts_active',
  'contract_info',
  'contract_accept_check',
  'contract_complete_check',
]);

export function isImmediatelyAnsweredContract(command: CopilotCommand): boolean {
  return IMMEDIATE_CONTRACT_KINDS.has(command.kind);
}

/**
 * A probe question's words are fixed by its pattern and name only a probe number or "this probe".
 * A system, body or element the extractor finds among them ("has" is a prefix of Hassium) is not a
 * target, so it must not refuse the question.
 */
export function takesProbeReference(command: CopilotCommand): boolean {
  return command.kind === 'probe_detail' || command.kind === 'probe_list';
}

/**
 * A status question about a probe or AutoPylot has words fixed by its pattern, so a name the extractor
 * finds among them ("has autopylot finished?": "has" starts Hassium) is not a target.
 */
function readsFixedWords(command: CopilotCommand): boolean {
  return (
    takesProbeReference(command) || command.kind === 'pybot_status' || command.kind === 'pybot_dump'
  );
}

/** Commands whose argument is a named system or body. */
export function takesNamedTarget(command: CopilotCommand): boolean {
  return TARGETED_KINDS.has(command.kind);
}

/** The turn a command leaves in the memory: a read keeps its text, a change keeps nothing. */
export function turnFor(command: CopilotCommand, text: string): LastTurn {
  return isReadOnlyCommand(command) ? { kind: 'read', text } : { kind: 'change' };
}
