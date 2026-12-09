import { describe, expect, it } from 'vitest';
import {
  MINIGAME_LOG_SCHEMA,
  buildMinigameLogExport,
  minigameExportFileName,
  parseMinigameLogExport,
  type DeviceInfo,
  type StoredAttempt,
} from './minigameLogExport';

const DEVICE: DeviceInfo = {
  userAgent: 'test',
  viewport: [390, 844],
  dpr: 3,
  standalone: false,
  reducedMotion: false,
};

const ATTEMPT: StoredAttempt = {
  at: '2026-12-08T14:32:00.000Z',
  key: 'seed::GAME::ctx::1',
  mode: 'LIVE',
  params: { power: 3 },
  log: { steps: 12, events: [{ step: 0, input: [1] }] },
};

const build = (overrides: Record<string, number> = {}) =>
  buildMinigameLogExport({
    exportedAt: '2026-12-08T14:35:00.000Z',
    goldenHash: 'abc12345',
    device: DEVICE,
    game: { id: 'GAME', name: 'The Game', simRevision: 1 },
    defaults: { power: 2 },
    overrides,
    attempts: [ATTEMPT],
    judge: () => ({ won: true, steps: 12, finalMode: 'DONE', trace: [] }),
  });

describe('buildMinigameLogExport', () => {
  it('stamps the schema and judges every attempt with the game’s judge', () => {
    const file = build();
    expect(file.schema).toBe(MINIGAME_LOG_SCHEMA);
    expect(file.attempts).toEqual([
      { ...ATTEMPT, steps: 12, verdict: { won: true, finalMode: 'DONE' } },
    ]);
    expect(file.build.goldenHash).toBe('abc12345');
  });

  it('labels a tuned export', () => {
    expect(build().tuning).toEqual({ defaults: { power: 2 }, overrides: {}, tuned: false });
    expect(build({ power: 3 }).tuning.tuned).toBe(true);
  });
});

describe('parseMinigameLogExport', () => {
  it('reads back what was built', () => {
    const file = build();
    expect(parseMinigameLogExport(JSON.stringify(file))).toEqual(file);
  });

  it.each([
    ['not json', '{'],
    ['an array', '[]'],
    ['another schema', JSON.stringify({ ...build(), schema: 'other/v2' })],
    ['attempts that are not a list', JSON.stringify({ ...build(), attempts: 3 })],
    ['an attempt without a verdict', JSON.stringify({ ...build(), attempts: [{ key: 'k' }] })],
    ['a game without an id', JSON.stringify({ ...build(), game: {} })],
    ['a game without a revision', JSON.stringify({ ...build(), game: { id: 'GAME' } })],
  ])('refuses %s', (_name, json) => {
    expect(parseMinigameLogExport(json)).toBeNull();
  });
});

describe('minigameExportFileName', () => {
  it('names the game and the minute', () => {
    expect(minigameExportFileName('Mining Probe Lander', '2026-12-08T14:32:10.000Z')).toBe(
      'minigame-mining-probe-lander-20261208-1432.json'
    );
  });
});
