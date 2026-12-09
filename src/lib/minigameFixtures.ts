/** Checks a recorded export (a fixture) against the game as it is now. */
import type { RunSetup, MinigameVerdict } from '@/engine/minigames/minigame.types';
import type { MinigameLogExportV1 } from './minigameLogExport';

/** The part of a game a fixture is checked against: a game's `MinigameBinding` fits it. */
export interface FixtureGame {
  readonly simRevision: number;
  readonly judge: (key: string, log: unknown, setup?: RunSetup) => MinigameVerdict;
}

export type FixtureResult =
  | { readonly status: 'ok'; readonly attempts: number }
  | { readonly status: 'needs-re-record'; readonly reason: string }
  | { readonly status: 'mismatch'; readonly reason: string };

/**
 * Replays every attempt of `file` and compares it with the verdict it recorded. A fixture made under
 * another `simRevision` is told apart from a broken sim: it needs a re-record, not a fix.
 */
export function checkFixture(file: MinigameLogExportV1, game: FixtureGame): FixtureResult {
  if (file.game.simRevision !== game.simRevision) {
    return {
      status: 'needs-re-record',
      reason: `recorded under sim revision ${String(file.game.simRevision)}, the game is at ${String(game.simRevision)}`,
    };
  }
  for (const attempt of file.attempts) {
    const again = game.judge(attempt.key, attempt.log, {
      params: attempt.params,
      course: attempt.course,
    });
    if (again.won !== attempt.verdict.won || again.finalMode !== attempt.verdict.finalMode) {
      return {
        status: 'mismatch',
        reason: `${attempt.key} replays to ${again.finalMode} (won: ${String(again.won)}), recorded ${attempt.verdict.finalMode} (won: ${String(attempt.verdict.won)})`,
      };
    }
    if (again.steps !== attempt.steps) {
      return {
        status: 'mismatch',
        reason: `${attempt.key} replays in ${String(again.steps)} steps, recorded ${String(attempt.steps)}`,
      };
    }
  }
  return { status: 'ok', attempts: file.attempts.length };
}
