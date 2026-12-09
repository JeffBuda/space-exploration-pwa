/** Checks a recorded export (a fixture) against the game as it is now. */
import type {
  MinigameLog,
  MinigameVerdict,
  Params,
  RunSetup,
} from '@/engine/minigames/minigame.types';
import {
  buildMinigameLogExport,
  type MinigameLogExportV1,
  type StoredAttempt,
} from './minigameLogExport';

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

/** The part of a game a new fixture is recorded from: a game's `MinigameBinding` fits it, with the title for `name`. */
export interface FixtureSource extends FixtureGame {
  readonly kind: string;
  readonly name: string;
  readonly maxSteps: number;
  readonly defaultParams: Params;
  readonly solve: (key: string) => MinigameLog;
}

const FIXTURE_TIME = '2026-12-08T14:32:00.000Z';

/**
 * A synthetic export of `game`: the oracle's winning flight and an idle losing one, each judged by the
 * game's own judge. Recording one per game gives the corpus test something to replay.
 */
export function buildFixture(game: FixtureSource, goldenHash: string): MinigameLogExportV1 {
  const attempt = (label: string, log: MinigameLog): StoredAttempt => ({
    at: FIXTURE_TIME,
    key: `fixture::${game.kind}::${label}::1`,
    mode: 'LIVE',
    params: game.defaultParams,
    log,
  });
  return buildMinigameLogExport({
    exportedAt: FIXTURE_TIME,
    goldenHash,
    device: {
      userAgent: 'synthetic fixture',
      viewport: [390, 844],
      dpr: 3,
      standalone: false,
      reducedMotion: false,
    },
    game: { id: game.kind, name: game.name, simRevision: game.simRevision },
    defaults: game.defaultParams,
    overrides: {},
    attempts: [
      attempt('oracle', game.solve(`fixture::${game.kind}::oracle::1`)),
      attempt('idle', { steps: game.maxSteps, events: [] }),
    ],
    judge: (stored) => game.judge(stored.key, stored.log, { params: stored.params }),
  });
}
