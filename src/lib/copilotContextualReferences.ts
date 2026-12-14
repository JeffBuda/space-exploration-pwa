/**
 * Contextual noun phrases for the Ship Co-Pilot: "that planet", "that system",
 * "the unscanned one", "the closest one". A phrase resolves only when the
 * remembered entities (checked against live state) — or, where the phrase has a
 * current-system pool, that pool — yield exactly one candidate; otherwise the
 * reply is a clarifying question. This module also owns the small outcome and
 * span helpers the other reference rules share. Pure.
 */
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { extractCopilotEntities } from './copilotEntityExtractor';
import {
  isReferableType,
  liveEntities,
  type ConversationContext,
  type ConversationEntity,
} from './copilotConversation';
import { selectedBodyOf, systemNameOf } from './copilotPlanSupport';
import { reachableSystemIds } from './copilotTargetScope';
import type { ReferenceOutcome } from './copilotTypes';

export function clarify(question: string): ReferenceOutcome {
  return { kind: 'clarify', question };
}

export function rewritten(text: string, echo: string, keepsOptions = false): ReferenceOutcome {
  return { kind: 'rewritten', text, echo, keepsOptions };
}

export function listOr(labels: readonly string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`;
}

/** A line that names a target outright needs no antecedent: the new target wins. */
export function namesTarget(input: string, state: GameState): boolean {
  return extractCopilotEntities(input, state).entities.some((entity) =>
    isReferableType(entity.type)
  );
}

export function distinctById(entities: readonly ConversationEntity[]): ConversationEntity[] {
  const byId = new Map<string, ConversationEntity>();
  for (const entity of entities) {
    if (!byId.has(entity.id)) byId.set(entity.id, entity);
  }
  return [...byId.values()];
}

export interface ReplaceSpan {
  readonly hit: { readonly start: number; readonly end: number };
  readonly label: string;
}

export function replaceSpans(input: string, spans: readonly ReplaceSpan[]): string {
  let text = input;
  for (const { hit, label } of [...spans].reverse()) {
    text = text.slice(0, hit.start) + label + text.slice(hit.end);
  }
  return text;
}

type ContextualQualifier = 'that' | 'closest' | 'nearest' | 'unscanned';
type ContextualNoun = 'planet' | 'moon' | 'body' | 'system' | 'one';

interface ContextualHit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly qualifier: ContextualQualifier;
  readonly noun: ContextualNoun;
}

const CONTEXTUAL_PHRASE =
  /\b(?:the\s+)?(that|closest|nearest|unscanned)\s+(planet|moon|body|system|one)\b/gi;

const QUALIFIERS: Readonly<Record<string, ContextualQualifier>> = {
  that: 'that',
  closest: 'closest',
  nearest: 'nearest',
  unscanned: 'unscanned',
};

const NOUNS: Readonly<Record<string, ContextualNoun>> = {
  planet: 'planet',
  moon: 'moon',
  body: 'body',
  system: 'system',
  one: 'one',
};

function contextualHits(input: string): ContextualHit[] {
  return [...input.matchAll(CONTEXTUAL_PHRASE)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    text: match[0],
    // The phrase pattern only captures these words, so the fallbacks never fire.
    qualifier: lookup(QUALIFIERS, match[1].toLowerCase()) ?? 'that',
    noun: lookup(NOUNS, match[2].toLowerCase()) ?? 'one',
  }));
}

function bodyOf(id: string, state: GameState): CelestialBody | undefined {
  for (const systemId of reachableSystemIds(state)) {
    const body = (lookup(state.universeBodies, systemId) ?? []).find((b) => b.id === id);
    if (body) return body;
  }
  return undefined;
}

function matchesNoun(entity: ConversationEntity, noun: ContextualNoun, state: GameState): boolean {
  if (noun === 'system') return entity.type === 'system';
  if (noun === 'one') return entity.type === 'body' || entity.type === 'system';
  if (entity.type !== 'body') return false;
  if (noun === 'body') return true;
  return bodyOf(entity.id, state)?.kind === noun;
}

function keepsQualifier(
  entity: ConversationEntity,
  qualifier: ContextualQualifier,
  state: GameState
): boolean {
  if (qualifier !== 'unscanned') return true;
  return entity.type === 'system'
    ? !state.scannedSystemIds.includes(entity.id)
    : !state.scannedBodyIds.includes(entity.id);
}

function contextCandidates(
  hit: ContextualHit,
  context: ConversationContext,
  state: GameState
): ConversationEntity[] {
  return distinctById(liveEntities(context, state)).filter(
    (entity) => matchesNoun(entity, hit.noun, state) && keepsQualifier(entity, hit.qualifier, state)
  );
}

function bodyEntity(body: CelestialBody): ConversationEntity {
  return { id: body.id, type: 'body', label: body.name };
}

/** Candidates from the ship's own system when conversation memory has none. */
function currentCandidates(hit: ContextualHit, state: GameState): ConversationEntity[] {
  const current: ConversationEntity = {
    id: state.currentLocationId,
    type: 'system',
    label: systemNameOf(state, state.currentLocationId),
  };
  const currentKnown = state.revealedNodeIds.includes(state.currentLocationId) ? [current] : [];
  if (hit.noun === 'system') {
    return currentKnown.filter((entity) => keepsQualifier(entity, hit.qualifier, state));
  }
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  if (hit.noun === 'one') {
    if (hit.qualifier !== 'unscanned') return [];
    return [
      ...currentKnown.filter((entity) => keepsQualifier(entity, hit.qualifier, state)),
      ...bodies.filter((body) => !state.scannedBodyIds.includes(body.id)).map(bodyEntity),
    ];
  }
  const kindMatches = bodies.filter((body) => hit.noun === 'body' || body.kind === hit.noun);
  // While orbiting a body, "that planet"/"that moon" points at it.
  const selected = selectedBodyOf(state);
  if (hit.qualifier === 'that' && selected && kindMatches.some((body) => body.id === selected.id)) {
    return [bodyEntity(selected)];
  }
  return kindMatches
    .filter((body) => keepsQualifier(bodyEntity(body), hit.qualifier, state))
    .map(bodyEntity);
}

/** The nearest of several remembered systems by direct-lane distance, when one is strictly nearest. */
function nearestSystem(
  candidates: readonly ConversationEntity[],
  state: GameState
): ConversationEntity[] {
  if (!candidates.every((entity) => entity.type === 'system')) return [...candidates];
  const distances = candidates.map((entity) => {
    const edge = state.universeEdges.find(
      (lane) =>
        (lane.sourceId === state.currentLocationId && lane.targetId === entity.id) ||
        (lane.targetId === state.currentLocationId && lane.sourceId === entity.id)
    );
    return edge?.distanceLY ?? Number.POSITIVE_INFINITY;
  });
  const nearest = Math.min(...distances);
  if (!Number.isFinite(nearest)) return [...candidates];
  const winners = candidates.filter((_, index) => distances[index] === nearest);
  return winners.length === 1 ? winners : [...candidates];
}

/**
 * "that planet", "the unscanned one", "the closest one": resolved only when the
 * remembered entities — or, for a qualifier with a current-system pool, that
 * pool — yield exactly one candidate. Closest/nearest rank only remembered
 * systems (bodies carry no distance in state), so a bare line with nothing
 * remembered still asks which one is meant.
 */
export function contextualReference(
  input: string,
  context: ConversationContext,
  state: GameState
): ReferenceOutcome | null {
  const hits = contextualHits(input);
  if (hits.length === 0 || namesTarget(input, state)) return null;
  const spans: ReplaceSpan[] = [];
  for (const hit of hits) {
    let pool = contextCandidates(hit, context, state);
    if (hit.qualifier === 'closest' || hit.qualifier === 'nearest') {
      pool = nearestSystem(pool, state);
    } else if (pool.length === 0) {
      pool = currentCandidates(hit, state);
    }
    if (pool.length === 0) {
      return clarify(`Which one do you mean by “${hit.text}”? Name the system or body.`);
    }
    if (pool.length > 1) {
      return clarify(
        `Which one do you mean by “${hit.text}”: ${listOr(pool.map((entity) => entity.label))}?`
      );
    }
    spans.push({ hit, label: pool[0].label });
  }
  const echo = spans
    .map(({ hit, label }) => `I took “${input.slice(hit.start, hit.end)}” to mean ${label}.`)
    .join(' ');
  return rewritten(replaceSpans(input, spans), echo);
}
