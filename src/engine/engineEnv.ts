/**
 * What the reducer is built from. The engine never imports a game: the composition root hands it
 * the registry, so the engine runs with any set of games, including none.
 */
import { lookup } from '@/lib/records';
import type { MinigameBinding } from './minigames/bind';
import type { MinigameKind } from './minigames/minigame.types';

export interface MinigameRegistry {
  /** The binding of `kind`, or undefined for a kind this registry does not know. */
  readonly get: (kind: MinigameKind) => MinigameBinding | undefined;
}

export interface EngineEnv {
  readonly minigames: MinigameRegistry;
}

export function registryOf(
  bindings: Readonly<Partial<Record<MinigameKind, MinigameBinding>>>
): MinigameRegistry {
  return {
    get: (kind) =>
      Object.prototype.hasOwnProperty.call(bindings, kind) ? lookup(bindings, kind) : undefined,
  };
}
