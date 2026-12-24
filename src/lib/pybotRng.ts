/**
 * Seeding the Python random generator of a script run. A leaf module, so the composition root can run
 * freighter scripts without importing the AutoPylot runtime (which imports the reducer).
 */
import type { PyBotRngState } from '@/engine/gameStateMachine.types';
import { seededRandom } from '@/pybot/vm/random/mersenne';

/** Deterministic 32-bit FNV-1a integer hash of a seed string for seeding MT19937. */
function seedNumberFromString(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Build a deterministic MT19937 RNG state from a run seed string. */
export function seedPyBotRng(seed: string): PyBotRngState {
  return seededRandom(seedNumberFromString(seed));
}
