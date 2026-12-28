/**
 * Reading of a question clause, shared by the inspection and probe question parsers: lower case,
 * straight apostrophes, no trailing punctuation and no greeting or polite lead-in. Pure.
 */
import { LEAD_IN, stripTrailingPunctuation } from './copilotNormalization';
import { readTimeQuestion } from './copilotTimeQuestion';

/** Lower-case, curly apostrophes straightened, trailing punctuation dropped, spaces collapsed. */
function normalizeQuestion(clause: string): string {
  const straightened = clause.toLowerCase().replace(/[’`]/g, "'");
  return stripTrailingPunctuation(straightened.trimEnd(), '?!.').replace(/\s+/g, ' ').trim();
}

/** "…, thanks" and "…, please" after the question. */
const TRAILING_POLITENESS = /(?:[\s,]+(?:please|pls|thanks|thank you|thx))+$/;

/** The normalized clause with any greeting, polite lead-in or closing thanks removed. */
export function questionText(clause: string): string {
  return normalizeQuestion(clause).replace(LEAD_IN, '').replace(TRAILING_POLITENESS, '');
}

/** The "when …" clause of a timing question in the clause, or null when the clause asks none. */
export function timeQuestionClause(clause: string): string | null {
  return readTimeQuestion(questionText(clause))?.when ?? null;
}

/** The first capture group: the named part, or null when the pattern named none. */
export function groupOrNull(match: RegExpExecArray): string | null {
  const groups: readonly (string | undefined)[] = match;
  return groups[1] ?? null;
}
