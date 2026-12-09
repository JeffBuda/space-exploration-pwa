/**
 * What the reducer is built from. The engine never imports a game: the composition root hands it
 * the registry, so the engine runs with any set of games, including none.
 */
import { lookup } from '@/lib/records';
import { createScopedRng, randomIntInclusive } from './codexNaming';
import type { GamePhase } from './gameStateMachine.types';
import type { MinigameBinding } from './minigames/bind';
import type { MinigameKind, MinigameTrigger } from './minigames/minigame.types';

const TRIGGER_SALT = 613;

export interface MinigameRegistry {
  /** The binding of `kind`, or undefined for a kind this registry does not know. */
  readonly get: (kind: MinigameKind) => MinigameBinding | undefined;
  /** The game that owns `phase`, or undefined when no game or several games do (the shared MINIGAME). */
  readonly forPhase: (phase: GamePhase) => MinigameBinding | undefined;
  /**
   * The game that answers `trigger`, or undefined when none does. With several candidates the seeded
   * `key` picks one, so the same key always picks the same game.
   */
  readonly forTrigger: (trigger: MinigameTrigger, key: string) => MinigameBinding | undefined;
}

export interface EngineEnv {
  readonly minigames: MinigameRegistry;
}

/** `candidates` are in list order, so a key picks the same game in every run of one build. */
function pickByKey(
  candidates: readonly MinigameBinding[],
  key: string
): MinigameBinding | undefined {
  if (candidates.length <= 1) return candidates[0];
  const index = randomIntInclusive(createScopedRng(key, TRIGGER_SALT), 0, candidates.length - 1);
  return candidates[index];
}

export function registryOf(
  bindings: Readonly<Partial<Record<MinigameKind, MinigameBinding>>>
): MinigameRegistry {
  const all = Object.values(bindings);
  return {
    get: (kind) =>
      Object.prototype.hasOwnProperty.call(bindings, kind) ? lookup(bindings, kind) : undefined,
    forPhase: (phase) => {
      const owners = all.filter((binding) => binding.phase === phase);
      return owners.length === 1 ? owners[0] : undefined;
    },
    forTrigger: (trigger, key) =>
      pickByKey(
        all.filter((binding) => binding.triggers.includes(trigger)),
        key
      ),
  };
}
