/**
 * How a target match becomes the Co-Pilot's reply: the matched id, a question about which one the
 * player means, or a "not on my charts" reply that names only what the player may know. Pure.
 */
import type { ConversationOption, MentionChoice, ReferableType } from './copilotConversation';
import { isReferencePhrase, UNCLEAR_REFERENCE_TEXT } from './copilotFallbacks';
import { matchTarget, type MatchCandidate, type MatchResult } from './copilotMatch';
import { listNames } from './copilotTargetScope';

/** A name that matched several targets: the query, and the targets it could mean. */
interface Ambiguity {
  readonly query: string;
  readonly choices: readonly MentionChoice[];
}

/**
 * A failed resolution: the reply to show, plus the choices it offers. An ambiguous name offers
 * the clause re-run with each choice; a missing element offers the local minable elements.
 */
export interface Failure {
  readonly error: string;
  readonly ambiguity?: Ambiguity;
  readonly options?: readonly ConversationOption[];
}

/** A matched target id, plus its auto-correction note. */
export type Target = { readonly value: string; readonly note: string | null } | Failure;

/** Wording of one kind of target: the list heading, the ambiguity and the "not found" reply. */
export interface TargetLabels {
  readonly plural: string;
  readonly entityType: ReferableType;
  readonly missing: (query: string, known: string) => string;
}

export const SYSTEM_LABELS: TargetLabels = {
  plural: 'known systems',
  entityType: 'system',
  missing: (query, known) => `“${query}” isn't on my known charts. I know: ${known}.`,
};

export const BODY_LABELS: TargetLabels = {
  plural: 'known bodies',
  entityType: 'body',
  missing: (query, known) =>
    `I couldn't find a known body matching “${query}”. Bodies here: ${known}.`,
};

/** Bodies the player has charted, in any system: used when the ship's own system is not implied. */
export const CHARTED_BODY_LABELS: TargetLabels = {
  plural: 'charted bodies',
  entityType: 'body',
  missing: (query, known) =>
    `I couldn't find a charted body matching “${query}”. Charted bodies: ${known}.`,
};

export const ELEMENT_LABELS: TargetLabels = {
  plural: 'elements',
  entityType: 'element',
  missing: (query) => `I couldn't find an element matching “${query}”.`,
};

/** Turn a match into a target id, a clarifying question, or a "not on my charts" reply. */
export function interpretMatch(
  query: string,
  result: MatchResult<string>,
  labels: TargetLabels,
  known: readonly string[],
  nameOf: (value: string) => string
): Target {
  if (result.status === 'match') {
    const note =
      result.via === 'typo' ? `I took “${query}” to mean ${nameOf(result.value)}.` : null;
    return { value: result.value, note };
  }
  if (result.status === 'ambiguous') {
    const names = result.values.map(nameOf);
    const choices = result.values.map((id) => ({ id, label: nameOf(id), type: labels.entityType }));
    const error =
      names.length === 1
        ? `“${query}” is too short to be sure. Did you mean ${names[0]}?`
        : `“${query}” matches several ${labels.plural}: ${listNames(names)}. Which one?`;
    return { error, ambiguity: { query, choices } };
  }
  if (isReferencePhrase(query)) return { error: UNCLEAR_REFERENCE_TEXT };
  return { error: labels.missing(query, listNames(known)) };
}

/** Match `query` against one candidate list and interpret the result. */
export function resolveTarget(
  query: string,
  candidates: readonly MatchCandidate<string>[],
  labels: TargetLabels
): Target {
  const nameOf = (value: string) => candidates.find((c) => c.value === value)?.keys[1] ?? value;
  const known = candidates.map((candidate) => nameOf(candidate.value));
  return interpretMatch(query, matchTarget(query, candidates), labels, known, nameOf);
}
