/**
 * Pure entity extraction for the Ship Co-Pilot.
 *
 * Finds game entities (systems, bodies, elements, quantities, directions and probe
 * tiers) in free text regardless of where the action verb sits, so "Mars is where I
 * want to go" yields the same destination entity as "set course for Mars".
 *
 * Extraction respects fog-of-war: systems are limited to revealedNodeIds, bodies are
 * scoped to the current system and other revealed systems, and hidden entities are
 * never resolved or disclosed.
 *
 * A word that matches several categories at the same strength is reported as an
 * ambiguity for each of them. It is never resolved by a fixed category priority.
 *
 * Pure: no state, no randomness, no side effects. It never dispatches or plans;
 * the session/classifier layer decides what to do with the entities.
 */

import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { matchTarget, type MatchCandidate, type MatchVia } from './copilotMatch';
import {
  ARGUMENT_NOISE,
  DIRECTION_WORDS,
  FILLER_PHRASES,
  NOISE_TOKENS,
  PROBE_TIERS,
  VERB_PHRASES,
} from './copilotVocabulary';

export type EntityType = 'system' | 'body' | 'element' | 'quantity' | 'direction' | 'probe_tier';

type ScopedEntityType = Extract<EntityType, 'system' | 'body' | 'element'>;

export interface ExtractedEntity {
  readonly type: EntityType;
  /** The text exactly as typed. */
  readonly rawText: string;
  readonly normalizedText: string;
  readonly value: string | number;
  /** Canonical id the engine can use (system id, element symbol, body id…). */
  readonly canonicalId?: string;
  readonly start: number;
  readonly end: number;
  /** How the mention was resolved. */
  readonly matchedBy: 'exact' | 'prefix' | 'fuzzy' | 'alias' | 'number';
}

export interface EntityExtractionResult {
  readonly entities: ExtractedEntity[];
  /** Mentions that look like entities but could not be resolved. */
  readonly unresolvedMentions: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly start: number;
    readonly end: number;
  }[];
  /** Mentions that matched several candidates or several categories and need disambiguation. */
  readonly ambiguities: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly candidateIds: readonly string[];
  }[];
}

interface Token {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** A word, a number or a contraction such as "kepler-186", "Let's" or "I'd". */
const WORD = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

/** How many tokens a number may sit from an entity and still count as its quantity. */
const QUANTITY_WINDOW = 3;

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

/** Words that are never entity mentions: filler, noise, argument glue and verbs. */
const SKIP_WORDS: ReadonlySet<string> = new Set([
  ...NOISE_TOKENS,
  ...FILLER_PHRASES,
  ...ARGUMENT_NOISE,
  ...VERB_PHRASES.map(([phrase]) => phrase.split(' ')[0]).filter((word) => word.length > 0),
]);

interface MentionScope {
  readonly systems: MatchCandidate<string>[];
  readonly bodies: MatchCandidate<string>[];
  readonly elements: MatchCandidate<string>[];
}

type TargetResolution =
  | { readonly status: 'match'; readonly value: string; readonly via: MatchVia }
  | {
      readonly status: 'ambiguous';
      readonly candidateIds: readonly string[];
      readonly via: MatchVia;
    }
  | { readonly status: 'none' };

const MATCH_STRENGTH: Readonly<Record<MatchVia, number>> = { exact: 0, prefix: 1, typo: 2 };

type FoundResolution = Exclude<TargetResolution, { readonly status: 'none' }>;

interface CategoryHit {
  readonly type: ScopedEntityType;
  readonly resolution: FoundResolution;
}

const ELEMENT_CANDIDATES: MatchCandidate<string>[] = ELEMENTS.map((element) => ({
  value: element.symbol,
  keys: [element.symbol, element.name],
}));

function scanTokens(text: string): Token[] {
  const tokens: Token[] = [];
  let match: RegExpExecArray | null;
  while ((match = WORD.exec(text)) !== null) {
    tokens.push({ text: match[0], start: match.index, end: match.index + match[0].length });
  }
  return tokens;
}

function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function systemCandidates(state: GameState): MatchCandidate<string>[] {
  return state.revealedNodeIds.map((id) => ({
    value: id,
    keys: [id, lookup(state.universeNodes, id)?.name ?? id],
  }));
}

function bodyCandidate(body: CelestialBody): MatchCandidate<string> {
  return { value: body.id, keys: [body.id, body.name] };
}

function bodyCandidates(state: GameState): MatchCandidate<string>[] {
  const here = (state.universeBodies[state.currentLocationId] ?? []).map(bodyCandidate);
  const elsewhere = state.revealedNodeIds
    .filter((id) => id !== state.currentLocationId)
    .flatMap((id) => (state.universeBodies[id] ?? []).map(bodyCandidate));
  return [...here, ...elsewhere];
}

function mentionScope(state: GameState): MentionScope {
  return {
    systems: systemCandidates(state),
    bodies: bodyCandidates(state),
    elements: ELEMENT_CANDIDATES,
  };
}

function resolveTarget(query: string, candidates: MatchCandidate<string>[]): TargetResolution {
  const result = matchTarget(query, candidates);
  if (result.status === 'match') return { status: 'match', value: result.value, via: result.via };
  if (result.status === 'ambiguous') {
    return { status: 'ambiguous', candidateIds: result.values, via: result.via };
  }
  return { status: 'none' };
}

/**
 * Resolve one token against the element candidates. Single letters are pronouns or
 * articles, not element references, and a two-letter prefix is too ambiguous to pin
 * an element on ("go" is not Gold).
 */
function resolveElement(
  token: Token,
  lower: string,
  elements: MatchCandidate<string>[]
): TargetResolution {
  if (token.text.length < 2) return { status: 'none' };
  const result = resolveTarget(lower, elements);
  if (result.status === 'match' && result.via === 'prefix' && token.text.length < 3) {
    return { status: 'none' };
  }
  return result;
}

/**
 * Categories that match a word at the strongest match strength win the word. An exact
 * name in one category therefore beats a prefix or typo hit in another.
 */
function resolveMention(token: Token, lower: string, scope: MentionScope): CategoryHit[] {
  const resolutions: { type: ScopedEntityType; resolution: TargetResolution }[] = [
    { type: 'system', resolution: resolveTarget(lower, scope.systems) },
    { type: 'body', resolution: resolveTarget(lower, scope.bodies) },
    { type: 'element', resolution: resolveElement(token, lower, scope.elements) },
  ];
  const found = resolutions.flatMap(({ type, resolution }) =>
    resolution.status === 'none' ? [] : [{ type, resolution }]
  );
  const strongest = Math.min(...found.map((hit) => MATCH_STRENGTH[hit.resolution.via]));
  return found.filter((hit) => MATCH_STRENGTH[hit.resolution.via] === strongest);
}

function entityFromMatch(
  type: EntityType,
  token: Token,
  resolution: Extract<FoundResolution, { readonly status: 'match' }>
): ExtractedEntity {
  return {
    type,
    rawText: token.text,
    normalizedText: normalizeKey(token.text),
    value: resolution.value,
    canonicalId: resolution.value,
    start: token.start,
    end: token.end,
    matchedBy: resolution.via === 'typo' ? 'fuzzy' : resolution.via,
  };
}

function entityFromAlias(type: EntityType, token: Token, value: string): ExtractedEntity {
  return {
    type,
    rawText: token.text,
    normalizedText: normalizeKey(token.text),
    value,
    canonicalId: value,
    start: token.start,
    end: token.end,
    matchedBy: 'alias',
  };
}

function aliasEntity(token: Token, lower: string): ExtractedEntity | undefined {
  const direction = lookup(DIRECTION_WORDS, lower);
  if (direction !== undefined) return entityFromAlias('direction', token, direction);
  if (PROBE_TIERS.has(lower)) return entityFromAlias('probe_tier', token, lower);
  return undefined;
}

function candidateIdsOf(resolution: FoundResolution): readonly string[] {
  return resolution.status === 'match' ? [resolution.value] : resolution.candidateIds;
}

/** Capitalized alphabetic words that match nothing in scope. */
function isProperNounMention(token: Token): boolean {
  return /^[A-Z][A-Za-z]+$/.test(token.text);
}

function numericValue(lower: string): number | undefined {
  if (/^\d+$/.test(lower)) return Number(lower);
  return lookup(NUMBER_WORDS, lower);
}

function isNearEntity(index: number, entityTokenIndices: ReadonlySet<number>): boolean {
  return [...entityTokenIndices].some((j) => Math.abs(index - j) <= QUANTITY_WINDOW);
}

/** Extract every game entity mentioned in `text`, independently of verb position. */
export function extractCopilotEntities(text: string, state: GameState): EntityExtractionResult {
  const tokens = scanTokens(text);
  const scope = mentionScope(state);
  const entities: ExtractedEntity[] = [];
  const ambiguities: EntityExtractionResult['ambiguities'] = [];
  const unresolvedMentions: EntityExtractionResult['unresolvedMentions'] = [];
  const entityTokenIndices = new Set<number>();

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();
    if (numericValue(lower) !== undefined || SKIP_WORDS.has(lower)) continue;

    const alias = aliasEntity(token, lower);
    if (alias !== undefined) {
      entities.push(alias);
      entityTokenIndices.add(i);
      continue;
    }

    const hits = resolveMention(token, lower, scope);
    if (hits.length === 0) {
      if (isProperNounMention(token)) {
        unresolvedMentions.push({
          type: 'system',
          rawText: token.text,
          start: token.start,
          end: token.end,
        });
      }
    } else if (hits.length === 1 && hits[0].resolution.status === 'match') {
      entities.push(entityFromMatch(hits[0].type, token, hits[0].resolution));
      entityTokenIndices.add(i);
    } else {
      for (const hit of hits) {
        ambiguities.push({
          type: hit.type,
          rawText: token.text,
          candidateIds: candidateIdsOf(hit.resolution),
        });
      }
    }
  }

  // A number is a quantity only when it sits near another entity (an element, direction,
  // tier, system or body), so "system 5" does not become a quantity while "buy 5 iron" does.
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();
    const value = numericValue(lower);
    if (value === undefined || !isNearEntity(i, entityTokenIndices)) continue;
    entities.push({
      type: 'quantity',
      rawText: token.text,
      normalizedText: lower,
      value,
      start: token.start,
      end: token.end,
      matchedBy: 'number',
    });
  }

  entities.sort((a, b) => a.start - b.start || a.end - b.end);
  return { entities, unresolvedMentions, ambiguities };
}
