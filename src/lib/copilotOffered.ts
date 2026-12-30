/**
 * The phrase StarBot last told the player to say ("Try saying: "port""), kept in view while the
 * player is still trying to say it: a failed attempt does not clear the suggestion, so the next
 * reply can repeat it and the next guess can lean towards it. It is dropped once it would no
 * longer run, so it never outlives the situation it was offered for.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotSession } from './copilotTypes';
import { parseCopilotCommand } from './shipCopilotParser';

/** How many of StarBot's latest messages are searched: enough to outlast a few failed attempts. */
const RECENT_REPLIES = 8;

const TRY_SAYING = /try saying:\s*"([^"]+)"/i;

function isRunnable(phrase: string, state: GameState): boolean {
  const command = parseCopilotCommand(phrase, state)?.command ?? null;
  return command !== null && planCopilotCommand(command, state).blocked === null;
}

/** The suggested phrase that would still run on this screen, or null. */
export function offeredPhrase(session: CopilotSession, state: GameState): string | null {
  const recent = session.messages
    .filter((message) => message.role === 'copilot')
    .slice(-RECENT_REPLIES)
    .reverse()
    .map((message) => TRY_SAYING.exec(message.text)?.[1]);
  const suggested = [session.context.lastAdvice?.suggestedUtterance, ...recent];
  return (
    suggested.find(
      (phrase): phrase is string => phrase !== undefined && isRunnable(phrase, state)
    ) ?? null
  );
}
