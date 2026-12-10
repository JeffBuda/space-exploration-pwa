/**
 * Which commands only read the game. A read-only command may be answered at once and may
 * be repeated with "again"; a command that changes the ship never repeats on its own.
 */
import { isOnboardingCommand } from './copilotOnboardingPlanner';
import { intentsForCommand } from './copilotIntentCatalog';
import type { LastTurn } from './copilotConversation';
import type { CopilotCommand } from './copilotTypes';

export function isReadOnlyCommand(command: CopilotCommand): boolean {
  if (isOnboardingCommand(command)) return true;
  const intents = intentsForCommand(command.kind);
  return intents.length > 0 && intents.every((intent) => intent.readOnly);
}

const TARGETED_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'info',
  'select',
  'deselect',
  'orbit',
  'mine',
  'buy',
  'sell',
]);

/** Commands whose argument is a named system or body. */
export function takesNamedTarget(command: CopilotCommand): boolean {
  return TARGETED_KINDS.has(command.kind);
}

/** The turn a command leaves in the memory: a read keeps its text, a change keeps nothing. */
export function turnFor(command: CopilotCommand, text: string): LastTurn {
  return isReadOnlyCommand(command) ? { kind: 'read', text } : { kind: 'change' };
}
