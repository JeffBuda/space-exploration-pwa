/**
 * Conversation memory for the Ship Co-Pilot: the few entities, option list and turn that a
 * follow-up may refer to. Pure data and pure functions, kept in the session and nowhere
 * else. Nothing is kept beyond the latest turn, and each stored entity is checked against
 * the live state before a reference uses it.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import type { EntityType, ExtractedEntity } from './copilotEntityExtractor';
import { reachableSystemIds } from './copilotTargetScope';
import type {
  ContractClarification,
  ContractListMemory,
  ConversationContext,
  ConversationEntity,
  ConversationOption,
  ConversationScope,
  LastAdvice,
  LastTurn,
  ReferableType,
} from './copilotTypes';

export type {
  ConversationContext,
  ConversationEntity,
  ConversationOption,
  LastTurn,
  ReferableType,
};

export const EMPTY_CONVERSATION_CONTEXT: ConversationContext = {
  lastEntities: [],
  lastCandidateList: [],
  lastTurn: null,
  lastAdvice: null,
  contractList: null,
  contractClarification: null,
  scope: null,
};

function scopeOf(state: GameState): ConversationScope {
  return { gamePhase: state.gamePhase, locationId: state.currentLocationId };
}

function isCurrent(context: ConversationContext, state: GameState): boolean {
  const { scope } = context;
  if (scope === null) return false;
  const now = scopeOf(state);
  return scope.gamePhase === now.gamePhase && scope.locationId === now.locationId;
}

function bodiesInReach(state: GameState) {
  return reachableSystemIds(state).flatMap((systemId) => state.universeBodies[systemId] ?? []);
}

/** Fog of war: a remembered entity counts only while the player may still know it. */
function isInReach(entity: ConversationEntity, state: GameState): boolean {
  if (entity.type === 'element') return true;
  if (entity.type === 'system') return state.revealedNodeIds.includes(entity.id);
  return bodiesInReach(state).some((body) => body.id === entity.id);
}

function labelOf(type: ReferableType, id: string, state: GameState): string {
  if (type === 'system') return lookup(state.universeNodes, id)?.name ?? id;
  if (type === 'element') return ELEMENTS.find((element) => element.symbol === id)?.name ?? id;
  return bodiesInReach(state).find((body) => body.id === id)?.name ?? id;
}

export function isReferableType(type: EntityType): type is ReferableType {
  return type === 'system' || type === 'body' || type === 'element';
}

function referableOf(entity: ExtractedEntity, state: GameState): ConversationEntity | null {
  const { type, canonicalId } = entity;
  if (!isReferableType(type) || canonicalId === undefined) return null;
  return { id: canonicalId, type, label: labelOf(type, canonicalId, state) };
}

/** Drop what was recorded in another state, before anything new is stored. */
function forgetStale(context: ConversationContext, state: GameState): ConversationContext {
  if (isCurrent(context, state)) return context;
  return {
    ...context,
    lastEntities: [],
    lastCandidateList: [],
    contractList: null,
    contractClarification: null,
    scope: null,
  };
}

/** The entities a follow-up may point at, if the state they were named in is still current. */
export function liveEntities(
  context: ConversationContext,
  state: GameState
): readonly ConversationEntity[] {
  if (!isCurrent(context, state)) return [];
  return context.lastEntities.filter((entity) => isInReach(entity, state));
}

/** The options of the last clarification, if they were offered in the current state. */
export function liveOptions(
  context: ConversationContext,
  state: GameState
): readonly ConversationOption[] {
  if (!isCurrent(context, state)) return [];
  return context.lastCandidateList.filter((option) => isInReach(option, state));
}

/** Store the referable entities named in the latest turn. A turn with none keeps the old ones. */
export function rememberEntities(
  context: ConversationContext,
  entities: readonly ExtractedEntity[],
  state: GameState
): ConversationContext {
  const named = entities.flatMap((entity) => referableOf(entity, state) ?? []);
  if (named.length === 0) return context;
  return { ...forgetStale(context, state), lastEntities: named, scope: scopeOf(state) };
}

export function rememberOptions(
  context: ConversationContext,
  options: readonly ConversationOption[],
  state: GameState
): ConversationContext {
  if (options.length === 0) return context;
  return { ...forgetStale(context, state), lastCandidateList: options, scope: scopeOf(state) };
}

export function rememberAdvice(
  context: ConversationContext,
  lastAdvice: LastAdvice
): ConversationContext {
  return { ...context, lastAdvice };
}

export function rememberTurn(context: ConversationContext, turn: LastTurn): ConversationContext {
  return { ...context, lastTurn: turn };
}

/** The option list lasts one turn. A contract clarification survives until the next parse supersedes it. */
export function forgetOptions(context: ConversationContext): ConversationContext {
  return { ...context, lastCandidateList: [] };
}

/** Store the contract lists as last displayed, replacing any earlier board. */
export function rememberContractList(
  context: ConversationContext,
  list: Omit<ContractListMemory, 'scope'>,
  state: GameState
): ConversationContext {
  return {
    ...forgetStale(context, state),
    contractList: { ...list, scope: scopeOf(state) },
    contractClarification: null,
    scope: scopeOf(state),
  };
}

/** Store a "which contract?" question so the next bare pick can answer it. */
export function rememberContractClarification(
  context: ConversationContext,
  clarification: Omit<ContractClarification, 'scope'>,
  state: GameState
): ConversationContext {
  return {
    ...forgetStale(context, state),
    contractClarification: { ...clarification, scope: scopeOf(state) },
    scope: scopeOf(state),
  };
}

/** The displayed contract lists, only while phase and place still match. */
export function liveContractList(
  context: ConversationContext,
  state: GameState
): ContractListMemory | null {
  const { contractList } = context;
  if (contractList === null) return null;
  const now = scopeOf(state);
  const current =
    contractList.scope.gamePhase === now.gamePhase &&
    contractList.scope.locationId === now.locationId;
  return current ? contractList : null;
}

/** The outstanding contract clarification, only in the state that asked it. */
export function liveContractClarification(
  context: ConversationContext,
  state: GameState
): ContractClarification | null {
  const { contractClarification } = context;
  if (contractClarification === null) return null;
  const now = scopeOf(state);
  const current =
    contractClarification.scope.gamePhase === now.gamePhase &&
    contractClarification.scope.locationId === now.locationId;
  return current ? contractClarification : null;
}

/** A target a name could mean, before the clause is re-run with it. */
export interface MentionChoice {
  readonly id: string;
  readonly label: string;
  readonly type: ReferableType;
}

/** The clause with its last `mention` swapped for `label`, or null when the mention is absent. */
function replaceLastMention(clause: string, mention: string, label: string): string | null {
  if (mention === '') return null;
  const index = clause.toLowerCase().lastIndexOf(mention.toLowerCase());
  if (index < 0) return null;
  return `${clause.slice(0, index)}${label}${clause.slice(index + mention.length)}`;
}

/** One option per choice of an ambiguous name. Each option re-runs `clause` with that choice. */
export function optionsForMention(
  clause: string,
  mention: string,
  choices: readonly MentionChoice[]
): ConversationOption[] {
  return choices.flatMap((choice) => {
    const rewrite = replaceLastMention(clause, mention, choice.label);
    return rewrite === null ? [] : [{ ...choice, rewrite }];
  });
}
