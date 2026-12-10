/**
 * The targets a name may be matched against, scoped to what the player knows: revealed
 * systems, the bodies of revealed systems, and the elements. Pure.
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

/** Bodies of the given systems. Callers pass only revealed systems. */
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

export function elementCandidates(): MatchCandidate<string>[] {
  return ELEMENTS.map((element) => ({
    value: element.symbol,
    keys: [element.symbol, element.name],
  }));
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
