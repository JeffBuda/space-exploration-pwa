/**
 * Resolve a typed body name against the bodies of revealed systems (current system
 * first), so an unrevealed body can never match. Shared by `orbit <body>` and by
 * `info` when the argument names a body ("tell me about Earth"). Pure.
 *
 * A locator ("Luna in Sol", "Hawking c-1 at Hawking") scopes the body to the named
 * system: the suffix must match a revealed system and the body is matched only
 * among that system's bodies, so an unrevealed system can never resolve to a body
 * elsewhere and a mismatch never falls back to another system.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { MentionChoice } from './copilotConversation';
import { matchTarget, type MatchResult, type MatchVia } from './copilotMatch';
import { BODY_LABELS, interpretMatch } from './copilotTargetReply';
import { bodyCandidates, matchInScopes, systemCandidates } from './copilotTargetScope';

export type NamedBody =
  | {
      readonly status: 'match';
      readonly bodyId: string;
      readonly note: string | null;
      readonly via: MatchVia;
    }
  | {
      readonly status: 'ambiguous';
      readonly error: string;
      readonly query: string;
      readonly choices: readonly MentionChoice[];
    }
  | { readonly status: 'none'; readonly missing: string };

interface BodyScope {
  readonly here: ReturnType<typeof bodyCandidates>;
  readonly elsewhere: ReturnType<typeof bodyCandidates>;
  readonly everyone: ReturnType<typeof bodyCandidates>;
}

function scopesOf(state: GameState): BodyScope {
  const here = bodyCandidates([state.currentLocationId], state);
  const elsewhere = bodyCandidates(
    state.revealedNodeIds.filter((id) => id !== state.currentLocationId),
    state
  );
  return { here, elsewhere, everyone: [...here, ...elsewhere] };
}

function nameOf(scope: BodyScope, id: string): string {
  return scope.everyone.find((c) => c.value === id)?.keys[1] ?? id;
}

function namedFromResult(
  query: string,
  scope: BodyScope,
  result: MatchResult<string>,
  known: readonly string[]
): NamedBody {
  const target = interpretMatch(query, result, BODY_LABELS, known, (id) => nameOf(scope, id));
  if (!('error' in target))
    return { status: 'match', bodyId: target.value, note: target.note, via: target.via };
  if (target.ambiguity) {
    return {
      status: 'ambiguous',
      error: target.error,
      query: target.ambiguity.query,
      choices: target.ambiguity.choices,
    };
  }
  return { status: 'none', missing: target.error };
}

/**
 * The locator reading of `query`, or null when no split of it ends in a revealed
 * system name. Splits are tried with the longest body part first (the system part
 * is usually one word: "hawking c-1 hawking"). Once a suffix matches a revealed
 * system the reading is committed: the body is matched only in that system.
 */
function locatorResolution(query: string, state: GameState, scope: BodyScope): NamedBody | null {
  const tokens = query.split(/\s+/).filter((token) => token.length > 0);
  if (tokens.length < 2) return null;
  const systems = systemCandidates(state);
  for (let split = tokens.length - 1; split >= 1; split--) {
    const bodyPart = tokens.slice(0, split).join(' ');
    const systemPart = tokens.slice(split).join(' ');
    const system = matchTarget(systemPart, systems);
    if (system.status === 'none') continue;
    const systemIds = system.status === 'match' ? [system.value] : system.values;
    const bodies = bodyCandidates(systemIds, state);
    const known = bodies.map((c) => nameOf(scope, c.value));
    if (system.status === 'match') {
      const named = namedFromResult(bodyPart, scope, matchTarget(bodyPart, bodies), known);
      if (named.status === 'none') {
        const systemName = systems.find((c) => c.value === system.value)?.keys[1] ?? system.value;
        return {
          status: 'none',
          missing: `I couldn't find a known body matching “${bodyPart}” in ${systemName}. Bodies there: ${known.join(', ') || 'none'}.`,
        };
      }
      return named;
    }
    const named = namedFromResult(bodyPart, scope, matchTarget(bodyPart, bodies), known);
    if (named.status !== 'none') return named;
  }
  return null;
}

/** Resolve `query` to a body of a revealed system, current system first. */
export function resolveNamedBody(query: string, state: GameState): NamedBody {
  const scope = scopesOf(state);
  const plain = matchInScopes(query, [scope.here, scope.elsewhere]);
  if (plain.status === 'match') return namedFromResult(query, scope, plain, []);
  const located = locatorResolution(query, state, scope);
  if (located !== null) return located;
  return namedFromResult(
    query,
    scope,
    plain,
    scope.here.map((c) => nameOf(scope, c.value))
  );
}

/** A `body_info` command resolved from a name, or the failure to show instead. */
export type BodyInfoResolved =
  | {
      readonly command: { readonly kind: 'body_info'; readonly bodyId: string };
      readonly note: string | null;
      readonly via: MatchVia;
    }
  | {
      readonly error: string;
      readonly ambiguity: { readonly query: string; readonly choices: readonly MentionChoice[] };
    };

/** A name that resolves to a body as a `body_info` answer, or `null` when no body matches. */
export function resolveBodyInfo(query: string, state: GameState): BodyInfoResolved | null {
  const named = resolveNamedBody(query, state);
  if (named.status === 'match')
    return {
      command: { kind: 'body_info', bodyId: named.bodyId },
      note: named.note,
      via: named.via,
    };
  if (named.status === 'ambiguous')
    return { error: named.error, ambiguity: { query: named.query, choices: named.choices } };
  return null;
}
