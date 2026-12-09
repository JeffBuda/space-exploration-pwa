import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { omitKey } from '@/lib/records';

/**
 * Save migration: ambush state moved from `pirates` to the replay-verified `minigames`, and the
 * retired UNSAFE_RECOVERY phase (a failed landing now returns the probe to orbit) maps to ORBITING_BODY.
 */
export function withPirateDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const record = state as Record<string, unknown>;
  const retired = ['ambushRemainingSeconds', 'evasionProgress', 'pirates'];
  const current = retired.reduce((acc, key) => omitKey(acc, key), record);
  return {
    ...current,
    minigames: current.minigames ?? INITIAL_MINIGAMES,
    gamePhase: current.gamePhase === 'UNSAFE_RECOVERY' ? 'ORBITING_BODY' : current.gamePhase,
  };
}

/** Save migration: runs saved before pirate lane intel know no lanes either way. */
export function withLaneIntelDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    knownPirateEdgeIds: legacy.knownPirateEdgeIds ?? [],
    knownClearEdgeIds: legacy.knownClearEdgeIds ?? [],
  };
}

/** Save migration: runs saved before the discovery reveal have no `lastDiscovery`. */
export function withDiscoveryDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return { ...legacy, lastDiscovery: legacy.lastDiscovery ?? null };
}
