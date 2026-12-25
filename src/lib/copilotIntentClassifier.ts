/**
 * Ranked, deterministic intent classification for the Ship Co-Pilot.
 *
 * Instead of accepting the first recognized verb, the classifier scores every
 * semantic intent from the catalog against the normalized utterance and the
 * entities extracted from it. It selects an intent only when one clearly leads,
 * and every point comes from a named signal.
 *
 * A question, suggestion, negation or conditional can select only a read-only
 * intent. A mutating intent that such an utterance names is reported as unsafe
 * and is never selected.
 *
 * Pure: no state, no randomness, no side effects. A selected intent is only a
 * ranking result; the planners and the reducer preview stay the authority on
 * what a command does against live state.
 */

import type { GameState } from '@/engine/gameStateMachine.types';
import type { NormalizedInput, SpeechAct } from './copilotNormalization';
import {
  INTENTS,
  intentOfId,
  type IntentDefinition,
  type SemanticIntentId,
} from './copilotIntentCatalog';
import type { EntityExtractionResult, TargetChoice } from './copilotEntityExtractor';
import { SLOT_ENTITY_TYPE } from './copilotIntentCatalogContracts';
import { matchesWordsFuzzy } from './copilotMatch';

export interface IntentCandidate {
  readonly intentId: SemanticIntentId;
  readonly score: number;
  readonly matchedExamples: readonly string[];
  readonly reasons: readonly string[];
}

export type IntentClassificationReason =
  'matched' | 'ambiguous' | 'target_choice' | 'low_confidence' | 'no_match' | 'unsafe_speech_act';

/** Reasons that refuse a clause and ask the player instead of proposing a command. */
export const REFUSING_REASONS: ReadonlySet<IntentClassificationReason> = new Set([
  'unsafe_speech_act',
  'ambiguous',
  'target_choice',
]);

export interface IntentClassification {
  readonly selected: IntentCandidate | null;
  /** The candidates the classifier may choose from, best first. */
  readonly candidates: readonly IntentCandidate[];
  readonly needsClarification: boolean;
  readonly clarification?: string;
  readonly reason: IntentClassificationReason;
}

const SCORE = {
  examplePattern: 20,
  knownAlias: 25,
  /** A typo-tolerant phrase match scores below the exact phrase it stands in for. */
  fuzzyPhrase: 15,
  resolvedRequiredEntity: 20,
  compatiblePhase: 15,
} as const;

/** Signals that come from the words themselves. */
const LEXICAL_REASONS: ReadonlySet<string> = new Set([
  'example_pattern',
  'known_alias',
  'example_pattern_fuzzy',
  'known_alias_fuzzy',
]);

/** A candidate needs at least this score before it may be selected. */
const MIN_SCORE = 40;
/** The selected candidate must lead the runner-up by at least this much. */
const MIN_LEAD_OVER_SECOND = 10;

const SLOT = /\{(\w+)\}/g;

/** Speech acts that may select only a read-only intent. */
const HESITANT_SPEECH_ACTS: ReadonlySet<SpeechAct> = new Set([
  'QUESTION',
  'SUGGESTION',
  'NEGATED_COMMAND',
  'CONDITIONAL',
]);

const UNSAFE_REPLY =
  "I won't act on a question, suggestion or negation. Say the command directly if you want it.";
const LOW_CONFIDENCE_REPLY = "I'm not confident I understood that. Could you rephrase?";
const NO_MATCH_REPLY = "Sorry, I didn't catch a command.";

export function isHesitantSpeechAct(speechAct: SpeechAct): boolean {
  return HESITANT_SPEECH_ACTS.has(speechAct);
}

function wordsOf(text: string): readonly string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** True when every word of `phrase` appears in `words` in order (subsequence). */
function isSubsequence(phrase: readonly string[], words: readonly string[]): boolean {
  let pi = 0;
  for (const word of words) {
    if (pi < phrase.length && word === phrase[pi]) pi += 1;
  }
  return pi === phrase.length;
}

function matchesPhrase(phrase: readonly string[], words: readonly string[]): boolean {
  return phrase.length > 0 && isSubsequence(phrase, words);
}

/** Exact phrase first; the bounded-typo reading (`matchesWordsFuzzy`) only when exact fails. */
function matchesPhraseFuzzy(phrase: readonly string[], words: readonly string[]): boolean {
  return !matchesPhrase(phrase, words) && matchesWordsFuzzy(phrase, words);
}

/** Whether an example names the utterance, exactly or through a bounded typo correction. */
function exampleMatches(example: string, words: readonly string[]): boolean {
  const pattern = examplePatternWords(example);
  return matchesPhrase(pattern, words) || matchesWordsFuzzy(pattern, words);
}

const EXAMPLE_WORDS = new Map<string, readonly string[]>();
const ALIAS_WORDS = new Map<string, readonly string[]>();

/** Examples and aliases are a fixed set of strings, so their words are worked out once. */
function wordsCachedIn(
  cache: Map<string, readonly string[]>,
  text: string,
  compute: (text: string) => readonly string[]
): readonly string[] {
  const known = cache.get(text);
  if (known) return known;
  const words = compute(text);
  cache.set(text, words);
  return words;
}

function examplePatternWords(example: string): readonly string[] {
  return wordsCachedIn(EXAMPLE_WORDS, example, (text) => wordsOf(text.replace(SLOT, '')));
}

function aliasWords(alias: string): readonly string[] {
  return wordsCachedIn(ALIAS_WORDS, alias, wordsOf);
}

function isReadOnlyIntent(id: SemanticIntentId): boolean {
  return intentOfId(id)?.readOnly === true;
}

function requiredEntitiesPresent(
  intent: IntentDefinition,
  extracted: EntityExtractionResult
): boolean {
  const present = new Set(extracted.entities.map((entity) => entity.type));
  return (intent.requiredSlots ?? []).every((slot) => {
    const type = SLOT_ENTITY_TYPE.get(slot);
    return type !== undefined && present.has(type);
  });
}

interface Signal {
  readonly reason: string;
  readonly points: number;
}

function signalsFor(
  intent: IntentDefinition,
  words: readonly string[],
  extracted: EntityExtractionResult,
  state: GameState
): Signal[] {
  const signals: Signal[] = [];
  if (intent.examples.some((example) => matchesPhrase(examplePatternWords(example), words))) {
    signals.push({ reason: 'example_pattern', points: SCORE.examplePattern });
  } else if (
    intent.examples.some((example) => matchesPhraseFuzzy(examplePatternWords(example), words))
  ) {
    signals.push({ reason: 'example_pattern_fuzzy', points: SCORE.fuzzyPhrase });
  }
  if (intent.aliases.some((alias) => matchesPhrase(aliasWords(alias), words))) {
    signals.push({ reason: 'known_alias', points: SCORE.knownAlias });
  } else if (intent.aliases.some((alias) => matchesPhraseFuzzy(aliasWords(alias), words))) {
    signals.push({ reason: 'known_alias_fuzzy', points: SCORE.fuzzyPhrase });
  }
  if ((intent.requiredSlots ?? []).length > 0 && requiredEntitiesPresent(intent, extracted)) {
    signals.push({ reason: 'resolved_required_entity', points: SCORE.resolvedRequiredEntity });
  }
  if (intent.phaseHints?.includes(state.gamePhase) === true) {
    signals.push({ reason: 'compatible_phase', points: SCORE.compatiblePhase });
  }
  return signals;
}

function candidateFor(
  intent: IntentDefinition,
  words: readonly string[],
  extracted: EntityExtractionResult,
  state: GameState
): IntentCandidate {
  const signals = signalsFor(intent, words, extracted, state);
  return {
    intentId: intent.id,
    score: signals.reduce((total, signal) => total + signal.points, 0),
    matchedExamples: intent.examples.filter((example) => exampleMatches(example, words)),
    reasons: signals.map((signal) => signal.reason),
  };
}

/**
 * Score every intent the utterance could mean. An intent is a candidate only when the
 * words name it (an example or an alias). Entities and phase rank candidates but never
 * create one. An intent that needs an entity the utterance does not name is excluded,
 * so the legacy parser can explain what is missing ("Which element?").
 */
function rankIntents(
  normalized: NormalizedInput,
  extracted: EntityExtractionResult,
  state: GameState
): IntentCandidate[] {
  const words = wordsOf(normalized.normalized);
  return INTENTS.filter((intent) => intent.exactOnly !== true)
    .filter((intent) => requiredEntitiesPresent(intent, extracted))
    .map((intent) => candidateFor(intent, words, extracted, state))
    .filter((candidate) => candidate.reasons.some((reason) => LEXICAL_REASONS.has(reason)))
    .sort((a, b) => b.score - a.score || a.intentId.localeCompare(b.intentId));
}

interface Decision {
  readonly reason: IntentClassificationReason;
  readonly selected: IntentCandidate | null;
}

/** True when a matched example's words are the whole utterance — the most specific reading. */
function coversAllWords(candidate: IntentCandidate, words: readonly string[]): boolean {
  return candidate.matchedExamples.some(
    (example) => examplePatternWords(example).length === words.length
  );
}

/**
 * Pick the top candidate only when it is strong enough and clearly ahead — or when the
 * scores tie but exactly one candidate's matched example covers the whole utterance
 * ("depart spaceport" is undock's example verbatim; warp's bare "depart" covers half).
 */
function decide(ranked: readonly IntentCandidate[], words: readonly string[]): Decision {
  if (ranked.length === 0) return { reason: 'no_match', selected: null };
  const top = ranked[0];
  if (top.score < MIN_SCORE) return { reason: 'low_confidence', selected: null };
  if (ranked.length > 1 && top.score - ranked[1].score < MIN_LEAD_OVER_SECOND) {
    const near = ranked.filter((candidate) => top.score - candidate.score < MIN_LEAD_OVER_SECOND);
    const winners = near.filter((candidate) => coversAllWords(candidate, words));
    const winner = winners.at(0);
    if (winners.length === 1 && winner) return { reason: 'matched', selected: winner };
    return { reason: 'ambiguous', selected: null };
  }
  return { reason: 'matched', selected: top };
}

function ambiguityReply(candidates: readonly IntentCandidate[]): string {
  const options = candidates
    .slice(0, 3)
    .map((candidate) => candidate.intentId.replace(/_/g, ' '))
    .join(' or ');
  return `Did you mean to ${options}?`;
}

function clarificationFor(
  reason: IntentClassificationReason,
  candidates: readonly IntentCandidate[]
): string {
  if (reason === 'unsafe_speech_act') return UNSAFE_REPLY;
  if (reason === 'ambiguous') return ambiguityReply(candidates);
  if (reason === 'low_confidence') return LOW_CONFIDENCE_REPLY;
  return NO_MATCH_REPLY;
}

function firstChoice(choices: readonly TargetChoice[]): TargetChoice | undefined {
  return choices.length > 0 ? choices[0] : undefined;
}

/** Names both targets as the player typed them, and asks for one. */
function targetChoiceReply(choice: TargetChoice): string {
  return `Which one do you mean: “${choice.first}” or “${choice.second}”? Name one at a time.`;
}

/**
 * Classify one normalized utterance into the best-fitting semantic intent. A line that
 * offers a choice between two targets selects nothing: the player must name one.
 */
export function classifyCopilotIntent(
  normalized: NormalizedInput,
  extracted: EntityExtractionResult,
  state: GameState
): IntentClassification {
  const ranked = rankIntents(normalized, extracted, state);
  const hesitant = isHesitantSpeechAct(normalized.speechAct);
  const eligible = hesitant ? ranked.filter((c) => isReadOnlyIntent(c.intentId)) : ranked;
  const choice = firstChoice(extracted.choices);
  const decision: Decision = choice
    ? { reason: 'target_choice', selected: null }
    : decide(eligible, wordsOf(normalized.normalized));
  const blockedMutation =
    hesitant && ranked.some((c) => !isReadOnlyIntent(c.intentId) && c.score >= MIN_SCORE);
  const reason =
    blockedMutation && decision.reason !== 'matched' ? 'unsafe_speech_act' : decision.reason;
  const needsClarification = decision.selected === null;
  const clarification =
    reason === 'target_choice' && choice
      ? targetChoiceReply(choice)
      : clarificationFor(reason, eligible);
  return {
    selected: decision.selected,
    candidates: eligible,
    needsClarification,
    clarification: needsClarification ? clarification : undefined,
    reason,
  };
}
