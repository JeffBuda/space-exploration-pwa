import type { GameState } from '@/engine/gameStateMachine.types';

/** One thing that must hold for the game to be sound. It returns one sentence per problem, none when it holds. */
export interface Check {
  readonly id: string;
  readonly title: string;
  readonly problems: (state: GameState) => readonly string[];
}

/** Ids that appear more than once in a list. */
export function duplicates(ids: readonly string[]): readonly string[] {
  return [...new Set(ids.filter((id, at) => ids.indexOf(id) !== at))];
}
