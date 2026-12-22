/**
 * Pure entity extraction for the Ship Co-Pilot.
 *
 * Finds game entities (systems, bodies, elements, quantities, directions and probe
 * tiers) in free text regardless of where the action verb sits, so "Mars is where I
 * want to go" yields the same destination entity as "set course for Mars".
 *
 * Extraction respects fog-of-war: systems are limited to revealedNodeIds, bodies are
 * scoped to the current system and other revealed systems, and hidden entities are
 * never resolved or disclosed. Candidate lists come from copilotTargetScope, and
 * matching from copilotMatch, so the parser and this extractor agree.
 *
 * A word that matches several categories at the same strength is reported as an
 * ambiguity for each of them. It is never resolved by a fixed category priority.
 * Two targets joined by "or" are reported as a choice the player must make.
 *
 * Pure: no state, no randomness, no side effects. It never dispatches or plans;
 * the session/classifier layer decides what to do with the entities.
 */

import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { matchTarget, normalizeKey, type MatchCandidate, type MatchVia } from './copilotMatch';
import { claimCompositeMention } from './copilotBodyMention';
import {
  bodyCandidates,
  elementCandidates,
  reachableSystemIds,
  systemCandidates,
} from './copilotTargetScope';
import { extractProbeTier, PROBE_TIER_ALIASES } from './copilotProbeTiers';
import {
  ARGUMENT_NOISE,
  DIRECTION_WORDS,
  FILLER_PHRASES,
  NOISE_TOKENS,
  NUMBER_WORDS,
  VERB_PHRASES,
} from './copilotVocabulary';
import type {
  EntityExtractionResult,
  EntityType,
  ExtractedEntity,
  TargetChoice,
} from './copilotTypes';

export type { EntityExtractionResult, EntityType, ExtractedEntity, TargetChoice };

type ScopedEntityType = Extract<EntityType, 'system' | 'body' | 'element'>;

interface Token {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** A word, a number or a contraction such as "kepler-186", "Let's" or "I'd". */
const WORD = /[A-Za-z0-9]+(?:['’–—-][A-Za-z0-9]+)*/g;

/** How many tokens a number may sit from an entity and still count as its quantity. */
const QUANTITY_WINDOW = 3;

/** Words that are never entity mentions: filler, noise, argument glue and verbs. */
const SKIP_WORDS: ReadonlySet<string> = new Set([
  ...NOISE_TOKENS,
  ...FILLER_PHRASES,
  ...ARGUMENT_NOISE,
  ...VERB_PHRASES.map(([phrase]) => phrase.split(' ')[0]).filter((word) => word.length > 0),
]);

const ARTICLES: ReadonlySet<string> = new Set(['a', 'an', 'the']);

interface MentionScope {
  readonly systems: readonly MatchCandidate<string>[];
  readonly bodies: readonly MatchCandidate<string>[];
  readonly elements: readonly MatchCandidate<string>[];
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

/** Token positions that are entities of any type, and positions that name a system, body or element. */
interface MentionIndex {
  readonly claimed: ReadonlySet<number>;
  readonly targets: ReadonlySet<number>;
}

function scanTokens(text: string): Token[] {
  const tokens: Token[] = [];
  let match: RegExpExecArray | null;
  while ((match = WORD.exec(text)) !== null) {
    tokens.push({ text: match[0], start: match.index, end: match.index + match[0].length });
  }
  return tokens;
}

function mentionScope(state: GameState): MentionScope {
  return {
    systems: systemCandidates(state),
    bodies: bodyCandidates(reachableSystemIds(state), state),
    elements: elementCandidates(),
  };
}

function resolveTarget(
  query: string,
  candidates: readonly MatchCandidate<string>[]
): TargetResolution {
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
  elements: readonly MatchCandidate<string>[]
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
  const tierId = lookup(PROBE_TIER_ALIASES, lower);
  if (tierId !== undefined) return entityFromAlias('probe_tier', token, tierId);
  return undefined;
}

function claimProbeTierMention(
  tokens: readonly Token[],
  index: number,
  text: string
): { readonly entity: ExtractedEntity; readonly lastIndex: number } | null {
  const slice = tokens.slice(index, index + 3).map((t) => t.text);
  const match = extractProbeTier(slice);
  if (match?.start !== 0) return null;
  const lastIndex = index + match.end - 1;
  const firstToken = tokens[index];
  const lastToken = tokens[lastIndex];
  const rawText = text.slice(firstToken.start, lastToken.end);
  return {
    lastIndex,
    entity: {
      type: 'probe_tier',
      rawText,
      normalizedText: normalizeKey(rawText),
      value: match.tierId,
      canonicalId: match.tierId,
      start: firstToken.start,
      end: lastToken.end,
      matchedBy: 'alias',
    },
  };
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

/** The nearest word from `index` in direction `step` that is not a number or an article. */
function nearestWord(tokens: readonly Token[], index: number, step: 1 | -1): number | null {
  for (let j = index + step; j >= 0 && j < tokens.length; j += step) {
    const lower = tokens[j].text.toLowerCase();
    if (numericValue(lower) === undefined && !ARTICLES.has(lower)) return j;
  }
  return null;
}

/** A word that names nothing the game knows and is not a command or filler word, such as "somewhere". */
function isFreeWord(tokens: readonly Token[], j: number, mentions: MentionIndex): boolean {
  return !mentions.claimed.has(j) && !SKIP_WORDS.has(tokens[j].text.toLowerCase());
}

/** "A or B" is a choice when a target is on one side and another target or a free word on the other. */
function isChoice(tokens: readonly Token[], left: number, right: number, mentions: MentionIndex) {
  const leftTarget = mentions.targets.has(left);
  const rightTarget = mentions.targets.has(right);
  return (
    (leftTarget && (rightTarget || isFreeWord(tokens, right, mentions))) ||
    (rightTarget && isFreeWord(tokens, left, mentions))
  );
}

function targetChoicesIn(tokens: readonly Token[], mentions: MentionIndex): TargetChoice[] {
  const choices: TargetChoice[] = [];
  tokens.forEach((token, k) => {
    if (token.text.toLowerCase() !== 'or') return;
    const left = nearestWord(tokens, k, -1);
    const right = nearestWord(tokens, k, 1);
    if (left === null || right === null || !isChoice(tokens, left, right, mentions)) return;
    choices.push({ first: tokens[left].text, second: tokens[right].text });
  });
  return choices;
}

/** Extract every game entity mentioned in `text`, independently of verb position. */
export function extractCopilotEntities(text: string, state: GameState): EntityExtractionResult {
  const tokens = scanTokens(text);
  const scope = mentionScope(state);
  const entities: ExtractedEntity[] = [];
  const ambiguities: EntityExtractionResult['ambiguities'] = [];
  const unresolvedMentions: EntityExtractionResult['unresolvedMentions'] = [];
  const entityTokenIndices = new Set<number>();
  const targetTokenIndices = new Set<number>();
  const compositeTokenIndices = new Set<number>();

  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();
    if (numericValue(lower) !== undefined || SKIP_WORDS.has(lower)) {
      i++;
      continue;
    }

    const claimedEnd = claimCompositeMention(tokens, i, text, scope, state, {
      entities,
      ambiguities,
      entityTokenIndices,
      targetTokenIndices,
      compositeTokenIndices,
    });
    if (claimedEnd !== null) {
      i = claimedEnd + 1;
      continue;
    }

    const probeTier = claimProbeTierMention(tokens, i, text);
    if (probeTier !== null) {
      entities.push(probeTier.entity);
      for (let j = i; j <= probeTier.lastIndex; j++) {
        entityTokenIndices.add(j);
        if (j > i) compositeTokenIndices.add(j);
      }
      i = probeTier.lastIndex + 1;
      continue;
    }

    const alias = aliasEntity(token, lower);
    if (alias !== undefined) {
      entities.push(alias);
      entityTokenIndices.add(i);
      i++;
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
      targetTokenIndices.add(i);
    } else {
      targetTokenIndices.add(i);
      for (const hit of hits) {
        ambiguities.push({
          type: hit.type,
          rawText: token.text,
          candidateIds: candidateIdsOf(hit.resolution),
        });
      }
    }
    i++;
  }

  // A number is a quantity only when it sits near another entity (an element, direction,
  // tier, system or body), so "system 5" does not become a quantity while "buy 5 iron" does.
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();
    const value = numericValue(lower);
    if (value === undefined || compositeTokenIndices.has(i)) continue;
    if (!isNearEntity(i, entityTokenIndices)) continue;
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

  const claimed = new Set([...entityTokenIndices, ...targetTokenIndices]);
  const choices = targetChoicesIn(tokens, { claimed, targets: targetTokenIndices });
  entities.sort((a, b) => a.start - b.start || a.end - b.end);
  return { entities, unresolvedMentions, ambiguities, choices };
}
