/** Password Haxr's oracle pilot: the brute-force player the bot and the tests use. */
import type { PlannedInput } from '@/engine/minigames/bind';
import type { HaxrConfig, HaxrInput } from './types';

/** Tries A, B, C… in each slot until its letter locks, one guess per step: at most 26 guesses a slot. */
export function haxrOracle(config: HaxrConfig): readonly PlannedInput<HaxrInput>[] {
  return config.code
    .flatMap((target) => Array.from({ length: target + 1 }, (_, letter) => letter))
    .map((letter, step) => ({ step, input: { letter } }));
}
