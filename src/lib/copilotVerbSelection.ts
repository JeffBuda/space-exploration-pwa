/**
 * Verb selection for the Ship Co-Pilot parser. A clause may hold several verb phrases;
 * the classifier's intent picks which one builds the command. Pure: no state.
 *
 * Exact verb phrases always win. Only when a clause holds no exact verb does the scan
 * fall back to bounded typo tolerance (`copilotMatch.typoLimit`) over single-word verbs,
 * skipping stopwords and words already known to name an entity. A typo that fits two
 * different commands equally well is reported as ambiguous — never guessed.
 */
import type { CopilotCommand } from './copilotTypes';
import type { EntityExtractionResult } from './copilotEntityExtractor';
import { editDistance, typoLimit } from './copilotMatch';
import { intentOfId, intentsForCommand } from './copilotIntentCatalog';
import type { IntentClassification } from './copilotIntentClassifier';
import { ARGUMENT_NOISE, NOISE_TOKENS, VERBS } from './copilotVocabulary';

export type VerbKind = CopilotCommand['kind'];

export interface VerbHit {
  readonly kind: VerbKind;
  readonly index: number;
  readonly length: number;
  /** The classifier picked the body-inspection intent, so a body beats a system name. */
  readonly preferBody: boolean;
  /** Whether the typed words named the verb exactly or by a bounded typo correction. */
  readonly via: 'exact' | 'typo';
  /** The verb word as typed, when `via` is `'typo'`. */
  readonly typedVerb?: string;
  /** The canonical verb word the typo corrected to, when `via` is `'typo'`. */
  readonly correctedVerb?: string;
}

/** A typo'd word that fits two different commands equally well: the player must rephrase. */
export interface VerbAmbiguity {
  readonly typed: string;
  /** The canonical verb words the typo could mean, one per command kind. */
  readonly candidates: readonly string[];
}

export interface VerbScan {
  readonly hits: readonly VerbHit[];
  readonly ambiguity: VerbAmbiguity | null;
}

function matchesAt(tokens: readonly string[], phrase: readonly string[], index: number): boolean {
  return phrase.every((word, offset) => tokens[index + offset] === word);
}

function exactHit(kind: VerbKind, index: number, length: number): VerbHit {
  return { kind, index, length, preferBody: false, via: 'exact' };
}

/** Every non-overlapping exact verb phrase in the clause, left to right. */
function exactHits(tokens: readonly string[]): VerbHit[] {
  const hits: VerbHit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const verb = VERBS.find((candidate) => matchesAt(tokens, candidate.tokens, index));
    if (verb) {
      hits.push(exactHit(verb.kind, index, verb.tokens.length));
      index += verb.tokens.length;
    } else {
      index += 1;
    }
  }
  return hits;
}

/** Words that may name an entity or carry no command meaning: never fuzzy-read as a verb. */
function fuzzyExcluded(token: string, excluded: ReadonlySet<string>): boolean {
  return (
    excluded.has(token) ||
    NOISE_TOKENS.has(token) ||
    ARGUMENT_NOISE.has(token) ||
    !/^[a-z]+$/.test(token) ||
    typoLimit(token.length) === 0
  );
}

interface FuzzyCandidate {
  readonly kind: VerbKind;
  /** The canonical verb phrase, words joined. */
  readonly phrase: string;
  readonly length: number;
  /** Total edit distance over the phrase's mistyped words. */
  readonly distance: number;
}

/**
 * One typed word against its canonical partner inside a verb phrase: exact, or one bounded
 * typo (same guards as single-word verbs: first letter kept, within one letter of length,
 * distance inside `typoLimit`). `null` when the typed word cannot stand for the canonical one.
 */
function fuzzyWordDistance(
  typed: string,
  canonical: string,
  excluded: ReadonlySet<string>
): number | null {
  if (typed === canonical) return 0;
  if (fuzzyExcluded(typed, excluded)) return null;
  if (!typed.startsWith(canonical.charAt(0))) return null;
  if (Math.abs(typed.length - canonical.length) > 1) return null;
  const distance = editDistance(typed, canonical);
  return distance >= 1 && distance <= typoLimit(typed.length) ? distance : null;
}

/**
 * Every verb phrase starting at `index` that a typo could mean: each word exact or within
 * the typo budget, with at least one word mistyped. Single-word verbs are phrases of one.
 */
function fuzzyCandidatesAt(
  tokens: readonly string[],
  index: number,
  excluded: ReadonlySet<string>
): FuzzyCandidate[] {
  const candidates: FuzzyCandidate[] = [];
  for (const verb of VERBS) {
    if (index + verb.tokens.length > tokens.length) continue;
    let distance = 0;
    let mistyped = false;
    for (let offset = 0; offset < verb.tokens.length; offset++) {
      const wordDistance = fuzzyWordDistance(tokens[index + offset], verb.tokens[offset], excluded);
      if (wordDistance === null) {
        distance = -1;
        break;
      }
      distance += wordDistance;
      mistyped ||= wordDistance > 0;
    }
    if (distance >= 0 && mistyped) {
      candidates.push({
        kind: verb.kind,
        phrase: verb.tokens.join(' '),
        length: verb.tokens.length,
        distance,
      });
    }
  }
  return candidates;
}

/** The best fuzzy reading at one position, or the reason it cannot be read. */
type FuzzyReading =
  { readonly hit: Omit<VerbHit, 'preferBody'> } | { readonly ambiguity: VerbAmbiguity } | null;

function fuzzyReadingAt(
  tokens: readonly string[],
  index: number,
  excluded: ReadonlySet<string>
): FuzzyReading {
  const candidates = fuzzyCandidatesAt(tokens, index, excluded);
  if (candidates.length === 0) return null;
  const best = Math.min(...candidates.map((candidate) => candidate.distance));
  const winners = candidates.filter((candidate) => candidate.distance === best);
  const byKind = new Map<VerbKind, FuzzyCandidate>();
  for (const winner of winners) {
    if (!byKind.has(winner.kind)) byKind.set(winner.kind, winner);
  }
  if (byKind.size > 1) {
    return {
      ambiguity: {
        typed: tokens[index],
        candidates: [...byKind.values()].map((winner) => winner.phrase),
      },
    };
  }
  const winner = [...byKind.values()][0];
  return {
    hit: {
      kind: winner.kind,
      index,
      length: winner.length,
      via: 'typo',
      typedVerb: tokens.slice(index, index + winner.length).join(' '),
      correctedVerb: winner.phrase,
    },
  };
}

/**
 * Scan a clause for verbs: exact phrases first; only when there are none, a bounded-typo
 * fallback over verb phrases (any word mistyped, the rest exact). `excluded` holds words
 * known to name an entity in this clause, which are never re-read as mistyped verbs.
 */
function fuzzyScan(tokens: readonly string[], excluded: ReadonlySet<string>): VerbScan {
  const hits: VerbHit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const reading = fuzzyReadingAt(tokens, index, excluded);
    if (reading === null) {
      index += 1;
      continue;
    }
    if ('ambiguity' in reading) return { hits: [], ambiguity: reading.ambiguity };
    hits.push({ ...reading.hit, preferBody: false });
    index += reading.hit.length;
  }
  return { hits, ambiguity: null };
}

export function scanVerbs(
  tokens: readonly string[],
  excluded: ReadonlySet<string> = new Set()
): VerbScan {
  const exact = exactHits(tokens);
  if (exact.length === 0) return fuzzyScan(tokens, excluded);
  // An exact verb wins — unless a typo'd phrase starts before it and spans it ("claer route",
  // where the exact "route" would otherwise be misread as a select verb).
  const firstExact = exact[0].index;
  for (let index = 0; index < firstExact; index++) {
    if (fuzzyReadingAt(tokens, index, excluded) !== null) return fuzzyScan(tokens, excluded);
  }
  return { hits: exact, ambiguity: null };
}

/** Every non-overlapping verb phrase in the clause, left to right (exact, else typo-tolerant). */
export function verbHits(tokens: readonly string[]): VerbHit[] {
  return [...scanVerbs(tokens).hits];
}

/** A verb read through a typo correction: the word as typed and the word it corrected to. */
export interface VerbCorrection {
  readonly typed: string;
  readonly corrected: string;
}

/** The correction a typo-read verb carries into its proposal, when it was typo-read. */
export function correctionOf(verb: VerbHit): VerbCorrection | undefined {
  return verb.via === 'typo' && verb.typedVerb && verb.correctedVerb
    ? { typed: verb.typedVerb, corrected: verb.correctedVerb }
    : undefined;
}

/** The proposal note: the verb correction (if any) ahead of any target auto-correction. */
export function correctionNote(
  correction: VerbCorrection | undefined,
  targetNote: string | null
): string | null {
  const text = correction
    ? `Did you mean “${correction.corrected}”? I read “${correction.typed}” as “${correction.corrected}”.`
    : null;
  const notes = [text, targetNote].filter((part): part is string => part !== null);
  return notes.length > 0 ? notes.join('\n') : null;
}

/** A typo'd verb tied between commands: name both readings instead of guessing one. */
export function verbAmbiguityReply(ambiguity: VerbAmbiguity): string {
  const options = ambiguity.candidates.map((candidate) => `“${candidate}”`).join(' or ');
  return `Did you mean ${options}? I read “${ambiguity.typed}” as either, so I won't guess.`;
}

/** The words in a clause that already name an entity: never re-read as mistyped verbs. */
export function entityTokens(extracted: EntityExtractionResult): ReadonlySet<string> {
  const tokens = new Set<string>();
  for (const mention of [...extracted.entities, ...extracted.unresolvedMentions]) {
    for (const token of mention.rawText.toLowerCase().split(/[^a-z0-9]+/)) {
      if (token.length > 0) tokens.add(token);
    }
  }
  return tokens;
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
