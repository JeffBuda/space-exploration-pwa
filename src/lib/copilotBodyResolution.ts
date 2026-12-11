/**
 * Resolve a typed body name against the bodies of revealed systems (current system
 * first), so an unrevealed body can never match. Shared by `orbit <body>` and by
 * `info` when the argument names a body ("tell me about Earth"). Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { MentionChoice } from './copilotConversation';
import { isReferencePhrase, UNCLEAR_REFERENCE_TEXT } from './copilotFallbacks';
import { bodyCandidates, listNames, matchInScopes } from './copilotTargetScope';

/** How a body name resolved: one body, several bodies, or none (with the reply for none). */
export type NamedBody =
  | { readonly status: 'match'; readonly bodyId: string; readonly note: string | null }
  | {
      readonly status: 'ambiguous';
      readonly error: string;
      readonly query: string;
      readonly choices: readonly MentionChoice[];
    }
  | { readonly status: 'none'; readonly missing: string };

/** Resolve `query` to a body of a revealed system, current system first. */
export function resolveNamedBody(query: string, state: GameState): NamedBody {
  const here = bodyCandidates([state.currentLocationId], state);
  const elsewhere = bodyCandidates(
    state.revealedNodeIds.filter((id) => id !== state.currentLocationId),
    state
  );
  const everyone = [...here, ...elsewhere];
  const nameOf = (id: string) => everyone.find((c) => c.value === id)?.keys[1] ?? id;
  const result = matchInScopes(query, [here, elsewhere]);
  if (result.status === 'match') {
    const note =
      result.via === 'typo' ? `I took “${query}” to mean ${nameOf(result.value)}.` : null;
    return { status: 'match', bodyId: result.value, note };
  }
  if (result.status === 'ambiguous') {
    const names = result.values.map(nameOf);
    return {
      status: 'ambiguous',
      error: `“${query}” matches several known bodies: ${listNames(names)}. Which one?`,
      query,
      choices: result.values.map((id) => ({ id, label: nameOf(id), type: 'body' as const })),
    };
  }
  const missing = isReferencePhrase(query)
    ? UNCLEAR_REFERENCE_TEXT
    : `I couldn't find a known body matching “${query}”. Bodies here: ${listNames(here.map((c) => nameOf(c.value)))}.`;
  return { status: 'none', missing };
}

/** A `body_info` command resolved from a name, or the failure to show instead. */
export type BodyInfoResolved =
  | {
      readonly command: { readonly kind: 'body_info'; readonly bodyId: string };
      readonly note: string | null;
    }
  | {
      readonly error: string;
      readonly ambiguity: { readonly query: string; readonly choices: readonly MentionChoice[] };
    };

/** A name that resolves to a body as a `body_info` answer, or `null` when no body matches. */
export function resolveBodyInfo(query: string, state: GameState): BodyInfoResolved | null {
  const named = resolveNamedBody(query, state);
  if (named.status === 'match')
    return { command: { kind: 'body_info', bodyId: named.bodyId }, note: named.note };
  if (named.status === 'ambiguous')
    return { error: named.error, ambiguity: { query: named.query, choices: named.choices } };
  return null;
}
