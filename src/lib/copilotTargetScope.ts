/**
 * The targets a name may be matched against, scoped to what the player knows: revealed
 * systems, their bodies, and the elements. Every entity resolver (the parser and the entity
 * extractor) reads its candidates from here. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { matchTarget, type MatchCandidate, type MatchResult, type MatchVia } from './copilotMatch';
import { ARGUMENT_NOISE } from './copilotVocabulary';

/**
 * The target words of an argument list. With `keepIfEmpty`, a list made only of noise words
 * is kept as typed, so the symbols `In` and `At` still resolve to Indium and Astatine.
 */
export function targetText(args: readonly string[], keepIfEmpty = false): string {
  const kept = args.filter((token) => !ARGUMENT_NOISE.has(token));
  return (kept.length === 0 && keepIfEmpty ? args : kept).join(' ');
}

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
 * A system the ship has entered (`isDiscovered`). Its minerals, spectral hints, market and jobs
 * are known only once visited; a revealed system that is not visited still has known bodies.
 */
export function isVisitedSystem(state: GameState, systemId: string): boolean {
  return (
    state.revealedNodeIds.includes(systemId) &&
    lookup(state.universeNodes, systemId)?.isDiscovered === true
  );
}

/** The ship's own system first, then the other revealed systems. Bodies are matched in these. */
export function reachableSystemIds(state: GameState): string[] {
  const others = state.revealedNodeIds.filter((id) => id !== state.currentLocationId);
  return [state.currentLocationId, ...others];
}

/** Bodies of the given systems. */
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

export interface BodyLocatorHit {
  readonly end: number;
  readonly systemStart: number;
  readonly body: MatchResult<string>;
  readonly systemId: string;
  readonly systemVia: MatchVia;
}

const LOCATOR_PREPOSITIONS: ReadonlySet<string> = new Set(['in', 'at']);

/**
 * A "<body> in <system>" locator starting at token `i`: the part after `in`/`at`
 * must match a revealed system and the part before it a body of that system only,
 * so the locator disambiguates same-named bodies and never reaches an unrevealed
 * system. The longest system reading wins ("Kepler 186" over "Kepler").
 */
export function bodyLocatorAt(
  texts: readonly { readonly text: string }[],
  i: number,
  systems: readonly MatchCandidate<string>[],
  state: GameState
): BodyLocatorHit | null {
  for (let p = i + 1; p <= Math.min(i + 3, texts.length - 2); p++) {
    if (!LOCATOR_PREPOSITIONS.has(texts[p].text.toLowerCase())) continue;
    const bodyText = texts
      .slice(i, p)
      .map((part) => part.text)
      .join(' ');
    for (let sysLength = 3; sysLength >= 1; sysLength--) {
      const end = p + sysLength;
      if (end > texts.length) continue;
      const systemText = texts
        .slice(p + 1, end)
        .map((part) => part.text)
        .join(' ');
      const system = matchTarget(systemText, systems);
      if (system.status !== 'match') continue;
      const body = matchTarget(bodyText, bodyCandidates([system.value], state));
      if (body.status === 'none') continue;
      return {
        end: end - 1,
        systemStart: p + 1,
        body,
        systemId: system.value,
        systemVia: system.via,
      };
    }
  }
  return null;
}
