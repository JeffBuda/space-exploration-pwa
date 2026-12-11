/**
 * Reading of a question clause, shared by the inspection and probe question parsers: lower case,
 * straight apostrophes, no trailing punctuation and no greeting or polite lead-in. Pure.
 */
const LEAD_IN = /^(?:(?:hi|hey|hello|ok|okay|so|um|uh|please)[\s,]+)*/;

/** Lower-case, curly apostrophes straightened, trailing punctuation dropped, spaces collapsed. */
function normalizeQuestion(clause: string): string {
  return clause
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[?!.]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The normalized clause with any greeting or polite lead-in removed. */
export function questionText(clause: string): string {
  return normalizeQuestion(clause).replace(LEAD_IN, '');
}

/** The first capture group: the named part, or null when the pattern named none. */
export function groupOrNull(match: RegExpExecArray): string | null {
  const groups: readonly (string | undefined)[] = match;
  return groups[1] ?? null;
}
