import { describe, expect, it } from 'vitest';
import type { MinigameVerdict } from '@/engine/minigames/minigame.types';
import { checkFixture, type FixtureGame, type FixtureResult } from './minigameFixtures';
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
