/**
 * The targets a name may be matched against, scoped to what the player knows: revealed
 * systems, the bodies of charted systems (revealed and visited), and the elements. Every entity resolver (the
 * parser and the entity extractor) reads its candidates from here. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { matchTarget, type MatchCandidate, type MatchResult } from './copilotMatch';

/**
 * Systems the player may know: only `revealedNodeIds`. Unrevealed systems are never a
 * candidate, so they cannot be matched, listed or proposed.
 */
export function systemCandidates(state: GameState): MatchCandidate<string>[] {
  return state.revealedNodeIds.map((id) => ({
    value: id,
    keys: [id, lookup(state.universeNodes, id)?.name ?? id],
  }));
}

/**
 * Systems whose bodies the player has charted: revealed, and visited (`isDiscovered`). A body
 * in a revealed system the ship has never entered is unknown, so it is never a candidate.
 */
export function isChartedSystem(state: GameState, systemId: string): boolean {
  return (
    state.revealedNodeIds.includes(systemId) &&
    lookup(state.universeNodes, systemId)?.isDiscovered === true
  );
}

export function chartedSystemIds(state: GameState): string[] {
  return state.revealedNodeIds.filter((id) => isChartedSystem(state, id));
}

/** The ship's own system first, then the other charted systems. Bodies are matched only in these. */
export function reachableSystemIds(state: GameState): string[] {
  const others = chartedSystemIds(state).filter((id) => id !== state.currentLocationId);
  return [state.currentLocationId, ...others];
}

/** Bodies of the given systems. Callers pass only charted systems. */
export function bodyCandidates(
  systemIds: readonly string[],
  state: GameState
): MatchCandidate<string>[] {
  return systemIds.flatMap((systemId) =>
    (state.universeBodies[systemId] ?? []).map((body) => ({
      value: body.id,
      keys: [body.id, body.name],
    }))
  );
}

const ELEMENT_TARGETS: readonly MatchCandidate<string>[] = ELEMENTS.map((element) => ({
  value: element.symbol,
  keys: [element.symbol, element.name],
}));

export function elementCandidates(): readonly MatchCandidate<string>[] {
  return ELEMENT_TARGETS;
}

export function listNames(names: readonly string[]): string {
  const shown = names.slice(0, 8).join(', ');
  return names.length > 8 ? `${shown}, …` : shown;
}

/** First scope (in priority order) that matches `query` at all; scopes are searched in turn. */
export function matchInScopes(
  query: string,
  scopes: readonly (readonly MatchCandidate<string>[])[]
): MatchResult<string> {
  for (const scope of scopes) {
    const result = matchTarget(query, scope);
    if (result.status !== 'none') return result;
  }
  return { status: 'none' };
}
