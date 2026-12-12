/**
 * The file a tester shares after playing a game: the attempts the log ring holds, each re-judged
 * by the game's own judge, under a versioned schema so old exports stay readable.
 */
import type {
  Course,
  MinigameLog,
  MinigameVerdict,
  Params,
} from '@/engine/minigames/minigame.types';

export const MINIGAME_LOG_SCHEMA = 'space-exploration-pwa/minigame-log/v1';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export type AttemptMode = 'LIVE' | 'PRACTICE' | 'SANDBOX';

/** One finished attempt as the ring keeps it. */
export interface StoredAttempt {
  /** ISO time the run finished. */
  readonly at: string;
  readonly key: string;
  readonly mode: AttemptMode;
  /** The parameter snapshot the run actually used. */
  readonly params: Params;
  readonly course?: Course;
  /** The inputs, as submitted. */
  readonly log: MinigameLog;
}

export interface ExportedAttempt extends StoredAttempt {
  readonly steps: number;
  readonly verdict: Pick<MinigameVerdict, 'won' | 'finalMode'>;
}

export interface DeviceInfo {
  readonly userAgent: string;
  readonly viewport: readonly [number, number];
  readonly dpr: number;
  readonly standalone: boolean;
  readonly reducedMotion: boolean;
}

export interface MinigameLogExportV1 {
  readonly schema: typeof MINIGAME_LOG_SCHEMA;
  readonly exportedAt: string;
  readonly build: { readonly goldenHash: string };
  readonly device: DeviceInfo;
  readonly game: { readonly id: string; readonly name: string; readonly simRevision: number };
  readonly tuning: {
    readonly defaults: Params;
    readonly overrides: Params;
    readonly tuned: boolean;
  };
  readonly attempts: readonly ExportedAttempt[];
}

export interface ExportInput {
  readonly exportedAt: string;
  readonly goldenHash: string;
  readonly device: DeviceInfo;
  readonly game: { readonly id: string; readonly name: string; readonly simRevision: number };
  readonly defaults: Params;
  readonly overrides: Params;
  readonly attempts: readonly StoredAttempt[];
  /** The game's pure judge: the same one the reducer calls. */
  readonly judge: (attempt: StoredAttempt) => MinigameVerdict;
}

export function buildMinigameLogExport(input: ExportInput): MinigameLogExportV1 {
  return {
    schema: MINIGAME_LOG_SCHEMA,
    exportedAt: input.exportedAt,
    build: { goldenHash: input.goldenHash },
    device: input.device,
    game: input.game,
    tuning: {
      defaults: input.defaults,
      overrides: input.overrides,
      tuned: Object.keys(input.overrides).length > 0,
    },
    attempts: input.attempts.map((attempt) => {
      const { won, finalMode, steps } = input.judge(attempt);
      return { ...attempt, steps, verdict: { won, finalMode } };
    }),
  };
}

/** A row of the ring, as far as the export can use it; a damaged row is skipped, not fatal. */
export function isStoredAttempt(value: unknown): value is StoredAttempt {
  return (
    isRecord(value) &&
    typeof value.at === 'string' &&
    typeof value.key === 'string' &&
    isRecord(value.log) &&
    Array.isArray(value.log.events)
  );
}

function isExportedAttempt(value: unknown): value is ExportedAttempt {
  if (!isRecord(value) || !isRecord(value.log) || !isRecord(value.verdict)) return false;
  return (
    typeof value.key === 'string' &&
    typeof value.steps === 'number' &&
    Array.isArray(value.log.events) &&
    typeof value.verdict.won === 'boolean'
  );
}

function isExportV1(value: unknown): value is MinigameLogExportV1 {
  return (
    isRecord(value) &&
    value.schema === MINIGAME_LOG_SCHEMA &&
    Array.isArray(value.attempts) &&
    value.attempts.every(isExportedAttempt) &&
    isRecord(value.game) &&
    typeof value.game.id === 'string' &&
    typeof value.game.simRevision === 'number'
  );
}

/** The export in `json`, or null when it is not a v1 export (a later schema is not guessed at). */
export function parseMinigameLogExport(json: string): MinigameLogExportV1 | null {
  try {
    const value: unknown = JSON.parse(json);
    return isExportV1(value) ? value : null;
  } catch {
    return null;
  }
}

/** `minigame-lander-20261208-1432.json` for the game `name` exported at `iso`. */
export function minigameExportFileName(name: string, iso: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const stamp = iso.slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  return `minigame-${slug}-${stamp}.json`;
}
