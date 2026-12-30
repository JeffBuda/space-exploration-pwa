/**
 * A spoken line the parser could not read, taken for the command it sounds like. The guess
 * is only ever one of the phrases that would run on this screen now, and a guess that changes
 * the game is asked about first, whatever the order would have done had it been heard right.
 * A guess that only reads the ship is answered at once, with a line saying what was heard.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { entryForLine, withAudit } from './copilotAudit';
import { append, idle, propose, say, type CopilotStep } from './copilotChatMessages';
import { runnablePhrases } from './copilotFallbacks';
import { closestBySound } from './copilotHeardAs';
import { stripTrailingPunctuation } from './copilotNormalization';
import { isReadOnlyCommand } from './copilotReadOnly';
import { answerNow } from './copilotRunSteps';
import type { CopilotSession } from './copilotTypes';
import { parseCopilotCommand } from './shipCopilotParser';

/** The phrase StarBot suggested comes first, so a tie goes to what the player was told to say. */
function candidatesFor(state: GameState, offered: string | null): readonly string[] {
  const phrases = runnablePhrases(state);
  return offered === null ? phrases : [offered, ...phrases];
}

/**
 * The step for a line that sounds like a command that would run now, or null when nothing
 * sounds close (or a guess at a change cannot be asked about because confirmations are off).
 */
export function heardStep(
  session: CopilotSession,
  input: string,
  text: string,
  state: GameState,
  nowMs: number,
  offered: string | null
): CopilotStep | null {
  const phrase = closestBySound(text, candidatesFor(state, offered));
  if (phrase === null) return null;
  const guess = parseCopilotCommand(phrase, state);
  const command = guess?.command ?? null;
  if (guess === null || command === null) return null;
  const readOnly = isReadOnlyCommand(command);
  if (!readOnly && !session.confirmations) return null;

  const heard = `I heard “${stripTrailingPunctuation(input, '.!?,')}”.`;
  const asked = append(
    session,
    { role: 'user', text: input, interpretation: `heard as: ${phrase}` },
    state,
    nowMs
  );
  const step = readOnly
    ? answerNow(
        say(asked, `${heard} Taking that as “${phrase}”.`, state, nowMs),
        phrase,
        command,
        state,
        nowMs
      )
    : idle(
        propose(
          asked,
          phrase,
          {
            command,
            summary: guess.summary,
            note: null,
            prompt: `${heard} Did you mean **${guess.summary}**? Proceed?`,
          },
          state,
          nowMs
        )
      );
  return withAudit(step, entryForLine(guess, input, state, nowMs));
}
