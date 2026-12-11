/**
 * Verb selection for the Ship Co-Pilot parser. A clause may hold several verb phrases;
 * the classifier's intent picks which one builds the command. Pure: no state.
 */
import type { CopilotCommand } from './copilotTypes';
import { intentOfId, intentsForCommand } from './copilotIntentCatalog';
import type { IntentClassification } from './copilotIntentClassifier';
import { VERBS } from './copilotVocabulary';

export type VerbKind = CopilotCommand['kind'];

export interface VerbHit {
  readonly kind: VerbKind;
  readonly index: number;
  readonly length: number;
  /** The classifier picked the body-inspection intent, so a body beats a system name. */
  readonly preferBody: boolean;
}

function matchesAt(tokens: readonly string[], phrase: readonly string[], index: number): boolean {
  return phrase.every((word, offset) => tokens[index + offset] === word);
}

/** Every non-overlapping verb phrase in the clause, left to right. */
export function verbHits(tokens: readonly string[]): VerbHit[] {
  const hits: VerbHit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const verb = VERBS.find((candidate) => matchesAt(tokens, candidate.tokens, index));
    if (verb) {
      hits.push({ kind: verb.kind, index, length: verb.tokens.length, preferBody: false });
      index += verb.tokens.length;
    } else {
      index += 1;
    }
  }
  return hits;
}

export function selectedKindOf(classification: IntentClassification): VerbKind | null {
  if (classification.selected === null) return null;
  return intentOfId(classification.selected.intentId)?.commandKind ?? null;
}

function isReadOnlyKind(kind: VerbKind): boolean {
  const intents = intentsForCommand(kind);
  return intents.length > 0 && intents.every((intent) => intent.readOnly);
}

/**
 * The verb whose kind the classifier selected. Without a selection, the first verb is used.
 * A question, suggestion, negation or conditional falls back only to a read-only verb.
 */
export function chooseVerb(
  hits: readonly VerbHit[],
  selectedKind: VerbKind | null,
  hesitant: boolean
): VerbHit | null {
  const preferred = hits.find((hit) => hit.kind === selectedKind);
  if (preferred) return { ...preferred, preferBody: selectedKind === 'body_info' };
  const usable = hesitant ? hits.filter((hit) => isReadOnlyKind(hit.kind)) : hits;
  const first = usable.at(0);
  return first ? { ...first, preferBody: selectedKind === 'body_info' } : null;
}
