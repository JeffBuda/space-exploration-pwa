/**
 * The `say` command: StarBot replies with the words the player gives it. It is chat only,
 * so it is answered at once and never reaches the engine.
 */
import { readOnlyPlan } from './copilotPlanSupport';
import type { CopilotPlan, SayCommand } from './copilotTypes';

/** Optional greetings and polite lead-ins, then `say` as a whole word, then the words. */
const SAY_PATTERN =
  /^(?:(?:hi|hey|hello|yo|ok|okay)[\s,]+)*(?:(?:please|pls|can you|could you|would you|will you)\s+)*say\b(.*)$/i;

/** A greeting keeps its words and loses the recipient's "to": "hi to Penelope" becomes "hi Penelope". */
const GREETING_TO =
  /^(hi|hey|hello|greetings|good (?:morning|afternoon|evening|night)|bye|goodbye|welcome)\s+to\s+/i;

const EMPTY_PROMPT = 'What should I say? For example: say hi to Penelope.';

function spokenWords(rest: string): string {
  return rest
    .trim()
    .replace(/^[:,]\s*/, '')
    .replace(/^that\s+/i, '')
    .replace(/^["“”]\s*|\s*["“”]$/g, '')
    .replace(GREETING_TO, '$1 ')
    .trim();
}

/** The `say` command in one clause, or `null` when the clause does not open with `say`. */
export function detectSayCommand(clause: string): SayCommand | null {
  const match = SAY_PATTERN.exec(clause.trim());
  if (match === null) return null;
  return { kind: 'say', text: spokenWords(match[1]) };
}

/** The reply is the words themselves, with the case and spelling the player typed. */
export function planSayCommand(command: SayCommand): CopilotPlan {
  if (command.text === '') return readOnlyPlan('Ask what to say', { text: EMPTY_PROMPT });
  return readOnlyPlan(`Say “${command.text}”`, { text: command.text });
}
