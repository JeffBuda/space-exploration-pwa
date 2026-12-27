/** Naming a system or a body in a debug line. Unlike every other command this sees the whole sector, revealed or not. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../records';
import { matchTarget, type MatchCandidate, type MatchVia } from '../copilotMatch';
import { placeLabel } from '../copilotDebugPlaces';
import { listNames } from '../copilotTargetScope';

export type PlaceHit =
  | { readonly kind: 'found'; readonly id: string; readonly via: MatchVia }
  | { readonly kind: 'ambiguous'; readonly ids: readonly string[] }
  | { readonly kind: 'none' };

const LOCATOR_WORDS: ReadonlySet<string> = new Set(['in', 'at']);

export function allSystemCandidates(state: GameState): MatchCandidate<string>[] {
  return Object.values(state.universeNodes).map((node) => ({
    value: node.id,
    keys: [node.id, node.name],
  }));
}

function bodyCandidates(state: GameState, systemId?: string): MatchCandidate<string>[] {
  const bodies =
    systemId === undefined
      ? Object.values(state.universeBodies).flat()
      : (lookup(state.universeBodies, systemId) ?? []);
  return bodies.map((body) => ({ value: body.id, keys: [body.id, body.name] }));
}

function hitOf(result: ReturnType<typeof matchTarget<string>>): PlaceHit {
  if (result.status === 'match') return { kind: 'found', id: result.value, via: result.via };
  if (result.status === 'ambiguous') return { kind: 'ambiguous', ids: result.values };
  return { kind: 'none' };
}

/** A system first, then a body, by exact name, prefix or typo. */
export function findPlace(query: string, state: GameState): PlaceHit {
  const system = hitOf(matchTarget(query, allSystemCandidates(state)));
  if (system.kind !== 'none') return system;
  return hitOf(matchTarget(query, bodyCandidates(state)));
}

/** A match worth acting on: exact or prefix. A typo is only a suggestion. */
const isSure = (hit: PlaceHit): hit is Extract<PlaceHit, { kind: 'found' }> =>
  hit.kind === 'found' && hit.via !== 'typo';

/** "<body> in <system>": the body is looked up in that system only, which tells same-named bodies apart. */
function locatedBody(words: readonly string[], state: GameState): string | null {
  for (let at = 1; at < words.length - 1; at++) {
    if (!LOCATOR_WORDS.has(words[at])) continue;
    const system = hitOf(matchTarget(words.slice(at + 1).join(' '), allSystemCandidates(state)));
    if (!isSure(system)) continue;
    const body = hitOf(matchTarget(words.slice(0, at).join(' '), bodyCandidates(state, system.id)));
    if (isSure(body)) return body.id;
  }
  return null;
}

export type MoveTarget =
  | { readonly kind: 'place'; readonly id: string }
  | { readonly kind: 'error'; readonly error: string };

export function ambiguousText(query: string, ids: readonly string[], state: GameState): string {
  const names = ids.map((id) => placeLabel(state, id));
  return `“${query}” matches several places: ${listNames(names)}. Say one of those ids, or "<body> in <system>".`;
}

function missText(query: string, guess: PlaceHit, state: GameState): string {
  const hint = guess.kind === 'found' ? ` Did you mean ${placeLabel(state, guess.id)}?` : '';
  return `No system or body matches “${query}”.${hint}`;
}

/** The place a `debug move` names. A typo, an unknown name or several matches say so instead of moving. */
export function resolveMoveTarget(words: readonly string[], state: GameState): MoveTarget {
  const query = words.join(' ');
  const located = locatedBody(words, state);
  if (located !== null) return { kind: 'place', id: located };
  const hit = findPlace(query, state);
  if (isSure(hit)) return { kind: 'place', id: hit.id };
  if (hit.kind === 'ambiguous')
    return { kind: 'error', error: ambiguousText(query, hit.ids, state) };
  return { kind: 'error', error: missText(query, hit, state) };
}
