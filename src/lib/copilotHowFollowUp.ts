/**
 * A bare follow-up "how" after StarBot has recommended a move ("how do I do that?").
 * The reply explains the concrete phrase to type for that recommendation — plus the
 * next step it leads to — or, with no recommendation on record, the current screen's
 * next step. Pure: it reads only the recorded advice, the last Co-Pilot text and state.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { stripTrailingPunctuation } from './copilotNormalization';
import { screenNextStepText } from './copilotOnboardingPlanner';
import type { LastAdvice } from './copilotTypes';

const HOW_FOLLOW_UPS: ReadonlySet<string> = new Set([
  'how',
  'and how',
  'how do i',
  'how do we',
  'how do i do that',
  'how do i do it',
  'how do i do this',
  'how do we do that',
  'how do we do it',
  'how does that work',
  'how does it work',
  'how to do that',
  'how to do it',
]);

function phraseOf(input: string): string {
  const straightened = input.toLowerCase().replace(/[’‘]/g, "'");
  return stripTrailingPunctuation(straightened, '.!?,').replace(/\s+/g, ' ').trim();
}

/** True for a bare "how" / "how do I do that?" with no action named in the line itself. */
export function isHowFollowUp(input: string): boolean {
  return HOW_FOLLOW_UPS.has(phraseOf(input));
}

/** The phrase a recommendation told the player to say, from "Try saying: …" or a `say "…"` step. */
export function recommendedUtterance(
  lastAdvice: LastAdvice | null,
  lastCopilotText: string | null
): string | null {
  if (lastAdvice?.suggestedUtterance) return lastAdvice.suggestedUtterance;
  if (lastCopilotText === null) return null;
  const tried = /try saying:\s*"([^"]+)"/i.exec(lastCopilotText);
  if (tried) return tried[1];
  const said = /\bsay "([^"]+)"/i.exec(lastCopilotText);
  return said ? said[1] : null;
}

/** The step that follows the recommended phrase, when the recommendation names a known move. */
function nextStepAfter(utterance: string, state: GameState): string | null {
  const verb = utterance.trim().toLowerCase().split(/\s+/)[0];
  switch (verb) {
    case 'orbit':
      return 'Then say "scan" to run the orbital scan of that body, and "land" once the scan completes.';
    case 'scan':
      return state.gamePhase === 'ORBITING_BODY'
        ? 'Then say "land" once the orbital scan completes.'
        : 'Then say "scan" already ran the system scan; pick a destination with "select <system>" and say "warp".';
    case 'select':
      return 'Then say "warp" to fly the first hop of the plotted route.';
    case 'warp':
      return 'While in transit, say "where am i" for the remaining time, or "wait" to pass the hop.';
    case 'land':
      return 'Then say "mine <element>" to start extracting, or "takeoff" to leave.';
    case 'mine':
      return 'Once the extraction cycle finishes, say "status" to see what you hold, or "takeoff" to leave.';
    case 'roll':
      return 'Playing the minigame itself also works; "roll" just takes the d100 instead.';
    default:
      return null;
  }
}

/** The answer to a bare "how" follow-up, given what StarBot last recommended. */
export function howFollowUpText(
  lastAdvice: LastAdvice | null,
  lastCopilotText: string | null,
  state: GameState
): string {
  const utterance = recommendedUtterance(lastAdvice, lastCopilotText);
  if (utterance !== null) {
    const lines = [`To do that, say "${utterance}".`];
    const next = nextStepAfter(utterance, state);
    if (next !== null) lines.push(next);
    lines.push('Confirm if StarBot asks you to proceed.');
    return lines.join('\n');
  }
  if (lastAdvice?.text) {
    return `${lastAdvice.text}\n${screenNextStepText(state)}`;
  }
  return `Here's how from here: ${screenNextStepText(state)}`;
}
