import { describe, expect, it } from 'vitest';
import type { MinigameVerdict } from '@/engine/minigames/minigame.types';
import {
  buildFixture,
  checkFixture,
  type FixtureGame,
  type FixtureResult,
  type FixtureSource,
} from './minigameFixtures';
import {
  buildMinigameLogExport,
  type MinigameLogExportV1,
  type StoredAttempt,
} from './minigameLogExport';

const ATTEMPT: StoredAttempt = {
  at: 't',
  key: 'k::1',
  mode: 'LIVE',
  params: {},
  log: { steps: 5, events: [] },
};

const verdict = (won: boolean, finalMode: string, steps: number): MinigameVerdict => ({
  won,
  finalMode,
  steps,
  trace: [],
});

const recorded = (simRevision: number): MinigameLogExportV1 =>
  buildMinigameLogExport({
    exportedAt: 't',
    goldenHash: 'h',
    device: { userAgent: 'u', viewport: [1, 1], dpr: 1, standalone: false, reducedMotion: false },
    game: { id: 'G', name: 'G', simRevision },
    defaults: {},
    overrides: {},
    attempts: [ATTEMPT],
    judge: () => verdict(true, 'DONE', 5),
  });

const gameAt = (simRevision: number, now: MinigameVerdict): FixtureGame => ({
  simRevision,
  judge: () => now,
});

const reasonOf = (result: FixtureResult): string => ('reason' in result ? result.reason : '');

describe('checkFixture', () => {
  it('accepts a fixture that still replays to what it recorded', () => {
    expect(checkFixture(recorded(1), gameAt(1, verdict(true, 'DONE', 5)))).toEqual({
      status: 'ok',
      attempts: 1,
    });
  });

  it('reports a verdict that changed under the same revision as a mismatch', () => {
    const result = checkFixture(recorded(1), gameAt(1, verdict(false, 'FAILED', 5)));
    expect(result.status).toBe('mismatch');
    expect(reasonOf(result)).toContain('k::1 replays to FAILED');
  });

  it('reports a step count that changed as a mismatch', () => {
    const result = checkFixture(recorded(1), gameAt(1, verdict(true, 'DONE', 9)));
    expect(result.status).toBe('mismatch');
    expect(reasonOf(result)).toContain('9 steps');
  });

  it('lists a fixture from another sim revision as needing a re-record, not as broken', () => {
    const result = checkFixture(recorded(1), gameAt(2, verdict(false, 'FAILED', 1)));
    expect(result).toEqual({
      status: 'needs-re-record',
      reason: 'recorded under sim revision 1, the game is at 2',
    });
  });
});

describe('buildFixture', () => {
  const source: FixtureSource = {
    kind: 'G',
    name: 'Game',
    simRevision: 3,
    maxSteps: 50,
    defaultParams: { level: 2 },
    solve: () => ({ steps: 4, events: [{ step: 0, input: [1] }] }),
    judge: (_key, log) => {
      const played = JSON.stringify(log).includes('"input"');
      return verdict(played, played ? 'WON' : 'LOST', 4);
    },
  };

  it('records the oracle win and an idle loss, each with the verdict the game gives', () => {
    const file = buildFixture(source, 'abc');
    expect(file.game).toEqual({ id: 'G', name: 'Game', simRevision: 3 });
    expect(file.build.goldenHash).toBe('abc');
    expect(file.attempts.map((attempt) => attempt.verdict)).toEqual([
      { won: true, finalMode: 'WON' },
      { won: false, finalMode: 'LOST' },
    ]);
    expect(file.attempts[1].log).toEqual({ steps: 50, events: [] });
  });

  it('makes a file the corpus check accepts for the same game', () => {
    expect(checkFixture(buildFixture(source, 'abc'), source)).toEqual({
      status: 'ok',
      attempts: 2,
    });
  });
});
