import type { GameState } from '@/engine/gameStateMachine.types';
import type { Word } from './tokens';
import type { Correction, DebugSource, DebugStage, Parsed } from './types';

/** What a parser step reads and writes: the game, and the words it had to fix on the way. */
export interface ParseContext {
  readonly state: GameState;
  readonly corrections: Correction[];
}

export function noteCorrection(ctx: ParseContext, typed: string, meant: string): void {
  if (typed.toLowerCase() !== meant.toLowerCase()) ctx.corrections.push({ typed, meant });
}

export interface FirstSegment {
  readonly source: DebugSource;
  readonly stages: readonly DebugStage[];
}

/** Reads the words after a verb into the command they name. */
export type Reader = (words: readonly Word[], ctx: ParseContext) => Parsed<FirstSegment>;

export const done = (
  source: DebugSource,
  stages: readonly DebugStage[] = []
): Parsed<FirstSegment> => ({
  ok: true,
  value: { source, stages },
});
