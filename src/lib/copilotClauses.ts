/**
 * Splits one Ship Co-Pilot line into clauses for compound requests.
 *
 * The grammar is small on purpose:
 *   - sentence breaks: `;`, a newline, or `.` `!` `?` followed by a space or the end
 *     (so `2.5` and `500.5` stay whole);
 *   - links between clauses: `and then` or `then` (sequence), `and` and `but` (independent),
 *     `, not` and `but not` (exclusion: the clause names what to leave out);
 *   - one condition: `if X, Y` (the condition opens) or `Y if X` (it closes);
 *   - `unless` and a second `if` are unsupported and reported, never guessed at.
 * A line with an odd number of double quotes is kept whole, so quoted text is not cut.
 * Pure: no state and no verb lookup. The planner decides what each clause means.
 */

type ClauseLink = 'start' | 'then' | 'and' | 'exclude';

export interface Clause {
  readonly text: string;
  /** How this clause joins the one before it. */
  readonly link: ClauseLink;
  /** The `if` condition that gates this clause, or null. */
  readonly condition: string | null;
}

interface Segmentation {
  readonly clauses: readonly Clause[];
  /** The construction this grammar cannot read, or null when every clause is supported. */
  readonly unsupported: string | null;
}

const QUOTE = /["“”]/g;
const LINK = /(?:\s*,\s*|\s+)?\b(?:and(?: then)?|but(?: not)?|then)\b\s+|\s*,\s*not\s+/gi;

/**
 * Pieces of `text` split on sentence breaks: runs of `;`/newlines, or runs of
 * `.`/`!`/`?` followed by whitespace or the end (so `2.5` stays whole). Mirrors
 * `String.split` on that pattern, including empty pieces.
 */
export function splitOnSentenceBreaks(text: string): string[] {
  const pieces: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(i);
    if (ch === ';' || ch === '\n') {
      pieces.push(text.slice(start, i));
      while (i < text.length && (text.charAt(i) === ';' || text.charAt(i) === '\n')) i++;
      start = i;
      continue;
    }
    if (ch === '.' || ch === '!' || ch === '?') {
      let end = i;
      while (end < text.length && '.!?'.includes(text.charAt(end))) end++;
      if (end === text.length || /\s/.test(text.charAt(end))) {
        pieces.push(text.slice(start, i));
        i = end;
        start = end;
        continue;
      }
      i = end;
      continue;
    }
    i++;
  }
  pieces.push(text.slice(start));
  return pieces;
}
const IF = /\bif\b/gi;
const UNLESS = /\bunless\b/i;

function linkOf(separator: string): ClauseLink {
  if (/\bthen\b/i.test(separator)) return 'then';
  if (/\bnot\b/i.test(separator)) return 'exclude';
  return 'and';
}

function splitSentences(line: string): string[] {
  if ((line.match(QUOTE) ?? []).length % 2 === 1) return [line.trim()];
  return splitOnSentenceBreaks(line)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '');
}

function clause(text: string, link: ClauseLink): Clause {
  return { text, link, condition: null };
}

/** Split on the link words. Each clause keeps the link that introduced it. */
function splitLinks(text: string, first: ClauseLink): Clause[] {
  const clauses: Clause[] = [];
  let link = first;
  let start = 0;
  for (const match of text.matchAll(LINK)) {
    const index = match.index;
    pushIfNotEmpty(clauses, clause(text.slice(start, index).trim(), link));
    link = linkOf(match[0]);
    start = index + match[0].length;
  }
  pushIfNotEmpty(clauses, clause(text.slice(start).trim(), link));
  return clauses;
}

function pushIfNotEmpty(clauses: Clause[], next: Clause): void {
  if (next.text !== '') clauses.push(next);
}

/** Attach a condition to the last clause only, or to every clause in the group. */
function gate(clauses: readonly Clause[], condition: string, scope: 'last' | 'all'): Clause[] {
  return clauses.map((item, index) =>
    scope === 'all' || index === clauses.length - 1 ? { ...item, condition } : item
  );
}

function splitSentence(sentence: string): Segmentation {
  if (UNLESS.test(sentence)) {
    return { clauses: [clause(sentence, 'start')], unsupported: 'unless' };
  }
  const ifs = [...sentence.matchAll(IF)];
  if (ifs.length > 1) {
    return { clauses: [clause(sentence, 'start')], unsupported: 'more than one if' };
  }
  if (ifs.length === 0) return { clauses: splitLinks(sentence, 'start'), unsupported: null };
  return { clauses: conditionalClauses(sentence, ifs[0].index), unsupported: null };
}

/** Drops a trailing "and" (with any spaces/commas before it) from a clause head. */
function withoutTrailingAnd(text: string): string {
  if (text.length < 3 || text.slice(-3).toLowerCase() !== 'and') return text;
  const beforeAnd = text.slice(0, -3);
  if (beforeAnd !== '' && /\w/.test(beforeAnd.charAt(beforeAnd.length - 1))) return text;
  let end = beforeAnd.length;
  while (end > 0 && /[\s,]/.test(beforeAnd.charAt(end - 1))) end--;
  return beforeAnd.slice(0, end);
}

/** `Y if X` gates the last clause before the `if`. `if X, Y` opens with the condition. */
function conditionalClauses(sentence: string, ifIndex: number): Clause[] {
  const before = sentence.slice(0, ifIndex).trim();
  const after = sentence.slice(ifIndex + 'if'.length).trim();
  const comma = after.indexOf(',');
  if (comma === -1) return gate(splitLinks(before, 'start'), after, 'last');
  const prefix = withoutTrailingAnd(before);
  const condition = after.slice(0, comma).trim();
  const dependent = splitLinks(after.slice(comma + 1).trim(), 'and');
  return [...splitLinks(prefix, 'start'), ...gate(dependent, condition, 'all')];
}

/** Split a line into clauses with their links and conditions, in the order they were typed. */
export function segmentRequest(line: string): Segmentation {
  const clauses: Clause[] = [];
  let unsupported: string | null = null;
  for (const sentence of splitSentences(line)) {
    const segment = splitSentence(sentence);
    clauses.push(...segment.clauses);
    unsupported ??= segment.unsupported;
  }
  return { clauses, unsupported };
}
