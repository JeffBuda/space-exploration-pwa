/** The whole-line lookup that also reads a timing question after a lead. Pure. */
import { matchExactCommand, type ExactMatch } from './copilotExactCommands';
import { timeQuestionClause } from './copilotQuestionText';

/**
 * The whole-line command or rewrite of a line, or of the "when …" clause of a timing question
 * ("can you tell me when will we arrive" is "when will we arrive").
 */
export function matchExactLine(clause: string): ExactMatch | null {
  const whole = matchExactCommand(clause);
  if (whole !== null) return whole;
  const when = timeQuestionClause(clause);
  return when === null ? null : matchExactCommand(when);
}
