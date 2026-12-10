/**
 * Pure entity extraction for the Ship Co-Pilot.
 *
 * Finds game entities (systems, bodies, elements, quantities, directions,
 * probe tiers) in free text independently of where the action verb sits, so
 * "Mars is where I want to go" yields the same destination entity as
 * "set course for Mars".
 *
 * Extraction respects fog-of-war: systems are limited to revealedNodeIds,
 * bodies are scoped to the current system and other revealed systems, and
 * hidden entities are never resolved or disclosed.
 *
 * Pure: no state, no randomness, no side effects. It never dispatches or plans;
 * the session/classifier layer decides what to do with the entities.
 */

import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { ELEMENTS } from '@/lib/elements';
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
  /** Mentions that matched several candidates and need disambiguation. */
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

const WORD = /[A-Za-z0-9-]+/g;

/** Direction words the player may type, for membership checks. */
const DIRECTION_SET: ReadonlySet<string> = new Set(Object.keys(DIRECTION_WORDS));

/** How many tokens away a number may be from another entity to count as its quantity. */
const QUANTITY_WINDOW = 2;

/** Words that are never entity mentions: filler, noise, argument glue and verbs. */
const SKIP_WORDS: ReadonlySet<string> = new Set([
  ...NOISE_TOKENS,
  ...FILLER_PHRASES,
  ...ARGUMENT_NOISE,
  ...VERB_PHRASES.map(([phrase]) => phrase.split(' ')[0]).filter((word) => word.length > 0),
]);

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

function bodyCandidates(state: GameState): MatchCandidate<string>[] {
  const here = (state.universeBodies[state.currentLocationId] ?? []).map((body) => ({
    value: body.id,
    keys: [body.id, body.name],
  }));
  const elsewhere = state.revealedNodeIds
    .filter((id) => id !== state.currentLocationId)
    .flatMap((id) =>
      (state.universeBodies[id] ?? []).map((body) => ({
        value: body.id,
        keys: [body.id, body.name],
      }))
    );
  return [...here, ...elsewhere];
}

function elementCandidates(): MatchCandidate<string>[] {
  return ELEMENTS.map((element) => ({
    value: element.symbol,
    keys: [element.symbol, element.name],
  }));
}

type TargetResolution =
  | { readonly status: 'match'; readonly value: string; readonly via: MatchVia }
  | { readonly status: 'ambiguous'; readonly candidateIds: readonly string[] }
  | { readonly status: 'none' };

function resolveTarget(query: string, candidates: MatchCandidate<string>[]): TargetResolution {
  const result = matchTarget(query, candidates);
  if (result.status === 'match') return { status: 'match', value: result.value, via: result.via };
  if (result.status === 'ambiguous') return { status: 'ambiguous', candidateIds: result.values };
  return { status: 'none' };
}

function entityFromMatch(
  type: EntityType,
  token: Token,
  resolution: Extract<TargetResolution, { readonly status: 'match' }>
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

/** Resolve one token against the system candidates, scoped by fog-of-war. */
function resolveSystem(
  token: Token,
  lower: string,
  systems: MatchCandidate<string>[]
): TargetResolution {
  return resolveTarget(lower, systems);
}

/** Resolve one token against the body candidates (current system first). */
function resolveBody(
  token: Token,
  lower: string,
  bodies: MatchCandidate<string>[]
): TargetResolution {
  return resolveTarget(lower, bodies);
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

/** Extract every game entity mentioned in `text`, independently of verb position. */
export function extractCopilotEntities(text: string, state: GameState): EntityExtractionResult {
  const tokens = scanTokens(text);
  const entities: ExtractedEntity[] = [];
  const ambiguities: EntityExtractionResult['ambiguities'] = [];
  const unresolvedMentions: EntityExtractionResult['unresolvedMentions'] = [];
  const seen = new Set<string>();
  const entityTokenIndices = new Set<number>();

  const systems = systemCandidates(state);
  const bodies = bodyCandidates(state);
  const elements = elementCandidates();

  // First pass: resolve every non-number token.
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();

    if (/^\d+$/.test(lower)) continue; // quantities are resolved in the second pass

    // Filler, noise, argument glue and command verbs are never entity mentions.
    if (SKIP_WORDS.has(lower)) continue;

    if (DIRECTION_SET.has(lower)) {
      addEntity(
        entities,
        seen,
        entityTokenIndices,
        i,
        entityFromAlias('direction', token, DIRECTION_WORDS[lower])
      );
      continue;
    }
    if (PROBE_TIERS.has(lower)) {
      addEntity(entities, seen, entityTokenIndices, i, entityFromAlias('probe_tier', token, lower));
      continue;
    }

    const system = resolveSystem(token, lower, systems);
    if (system.status === 'match') {
      addEntity(entities, seen, entityTokenIndices, i, entityFromMatch('system', token, system));
      continue;
    }
    if (system.status === 'ambiguous') {
      ambiguities.push({ type: 'system', rawText: token.text, candidateIds: system.candidateIds });
      continue;
    }

    const body = resolveBody(token, lower, bodies);
    if (body.status === 'match') {
      addEntity(entities, seen, entityTokenIndices, i, entityFromMatch('body', token, body));
      continue;
    }
    if (body.status === 'ambiguous') {
      ambiguities.push({ type: 'body', rawText: token.text, candidateIds: body.candidateIds });
      continue;
    }

    const element = resolveElement(token, lower, elements);
    if (element.status === 'match') {
      addEntity(entities, seen, entityTokenIndices, i, entityFromMatch('element', token, element));
      continue;
    }
    if (element.status === 'ambiguous') {
      ambiguities.push({
        type: 'element',
        rawText: token.text,
        candidateIds: element.candidateIds,
      });
      continue;
    }

    // Unresolved: an alphabetic proper-noun mention that matched nothing in scope —
    // typically fog-of-war or an out-of-bound typo. Never a hidden entity.
    if (
      /^[A-Za-z]+$/.test(token.text) &&
      token.text.length >= 2 &&
      /^[A-Z]/.test(token.text) &&
      !SKIP_WORDS.has(lower)
    ) {
      unresolvedMentions.push({
        type: 'system',
        rawText: token.text,
        start: token.start,
        end: token.end,
      });
    }
  }

  // Second pass: a standalone number is a quantity only when it sits beside another
  // entity (an element, direction, tier, system or body), so "system 5" does not
  // become a quantity while "buy 5 iron" does.
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.text.toLowerCase();
    if (!/^\d+$/.test(lower)) continue;
    const nearby = [...entityTokenIndices].some((j) => Math.abs(i - j) <= QUANTITY_WINDOW);
    if (!nearby) continue;
    const key = `quantity:${token.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entities.push({
      type: 'quantity',
      rawText: token.text,
      normalizedText: lower,
      value: Number(lower),
      start: token.start,
      end: token.end,
      matchedBy: 'number',
    });
  }

  entities.sort((a, b) => a.start - b.start || a.end - b.end);
  return { entities, unresolvedMentions, ambiguities };
}

function addEntity(
  entities: ExtractedEntity[],
  seen: Set<string>,
  entityTokenIndices: Set<number>,
  tokenIndex: number,
  entity: ExtractedEntity
): void {
  const key = `${entity.type}:${entity.canonicalId}:${entity.start}`;
  if (seen.has(key)) return;
  seen.add(key);
  entityTokenIndices.add(tokenIndex);
  entities.push(entity);
}
