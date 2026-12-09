import type { Course } from '@/engine/minigames/minigame.types';

/** The args of a sandbox story: the seed, and one number per parameter of the game, by id. */
export type SandboxArgs = Readonly<Record<string, number | string>>;

export interface SandboxStoryOptions {
  readonly course?: Course;
  readonly bodyName?: string;
  readonly safety?: 'Safe' | 'Unsafe';
}
