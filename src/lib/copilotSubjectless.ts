/**
 * Wrong-target validation for subjectless StarBot commands: a named target that is not a
 * self-reference is refused with a not-found or scope message instead of being silently
 * dropped while the command runs on the current location. Pure: reads only revealed names.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { bodyCandidates, reachableSystemIds, systemCandidates } from './copilotTargetScope';
import { BODY_LABELS, resolveTarget, SYSTEM_LABELS } from './copilotTargetReply';
import { ARGUMENT_NOISE } from './copilotVocabulary';
import type { VerbKind } from './copilotVerbSelection';

/** Self-referential words that may follow a subjectless verb without naming a target. */
export const SELF_LOCATION_ALIASES: ReadonlySet<string> = new Set([
  'here',
  'this',
  'current',
  'system',
  'planet',
  'body',
  'world',
  'ship',
  'status',
]);

/** Verb kinds with no target slot: named here, they act on the current location only. */
export const SUBJECTLESS_KINDS: ReadonlySet<VerbKind> = new Set([
  'scan',
  'status',
  'where',
  'cargo',
  'probes',
  'energy',
  'codex',
  'goals',
  'land',
  'takeoff',
  'warp',
  'abort',
  'port',
  'market',
  'start',
  'undock',
  'back',
  'continue',
  'roll',
  'undo',
  'save_route',
  'clear_route',
  'local_bodies',
  'minables_here',
]);

/** The argument phrase as typed (original case), recovered from the clause's raw tokens. */
function rawArgumentPhrase(args: readonly string[], rawTokens: readonly string[]): string {
  const picked: string[] = [];
  let next = 0;
  for (const raw of rawTokens) {
    if (next < args.length && raw.toLowerCase() === args[next]) {
      picked.push(raw);
      next += 1;
    }
  }
  return picked.length > 0 ? picked.join(' ') : args.join(' ');
}

/** The canonical name of a revealed system or body the phrase matches, or null. */
function revealedNameOf(phrase: string, state: GameState): string | null {
  const system = resolveTarget(phrase, systemCandidates(state), SYSTEM_LABELS);
  if (!('error' in system)) {
    return lookup(state.universeNodes, system.value)?.name ?? system.value;
  }
  const bodies = bodyCandidates(reachableSystemIds(state), state);
  const body = resolveTarget(phrase, bodies, BODY_LABELS);
  if (!('error' in body)) {
    return bodies.find((candidate) => candidate.value === body.value)?.keys[1] ?? body.value;
  }
  return null;
}

/**
 * Why a subjectless command must refuse its arguments: a target word that is not a
 * self-reference is never silently dropped. A revealed name gets a scope message;
 * anything else is reported as unknown or unrevealed (never naming hidden places).
 */
/** Question scaffolding after a verb ("how many probes do I have") names no target. */
const ARGUMENT_AUXILIARIES: ReadonlySet<string> = new Set([
  'do',
  'does',
  'did',
  'i',
  'we',
  'you',
  'is',
  'are',
  'am',
  'have',
  'has',
  'had',
  'got',
  'any',
  'many',
  'much',
  'can',
  'could',
  'will',
  'would',
]);

/** Words that complete a subjectless command's own name ("cargo hold") without naming a target. */
const SUBJECTLESS_NAME_TOKENS: Readonly<Record<string, ReadonlySet<string>>> = {
  cargo: new Set(['hold']),
};

export function subjectlessTargetError(
  kind: VerbKind,
  args: readonly string[],
  rawTokens: readonly string[],
  verbTokens: readonly string[],
  state: GameState
): string | null {
  const nameTokens = lookup(SUBJECTLESS_NAME_TOKENS, kind);
  const meaningful = args.filter(
    (token) =>
      !ARGUMENT_NOISE.has(token) &&
      !ARGUMENT_AUXILIARIES.has(token) &&
      token !== kind &&
      !(nameTokens?.has(token) ?? false) &&
      !verbTokens.includes(token)
  );
  if (meaningful.every((token) => SELF_LOCATION_ALIASES.has(token))) return null;
  const phrase = meaningful.join(' ');
  const revealed = revealedNameOf(phrase, state);
  if (revealed !== null) {
    return `“${revealed}” is known, but that command acts on your current location. Go there first, then try again.`;
  }
  return `Unknown or unrevealed target "${rawArgumentPhrase(args, rawTokens)}".`;
}
