import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { omitKey } from '@/lib/records';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The kinds of the games the build ships; a save naming any other kind is repaired. */
export type KnownKinds = ReadonlySet<string>;

const isKnownKind = (kinds: KnownKinds, kind: unknown): boolean =>
  typeof kind === 'string' && kinds.has(kind);

/** Where the player waits when the game they were playing no longer exists. */
const PHASE_AFTER_LOST_GAME: Readonly<Record<string, string>> = {
  PIRATE_ENCOUNTER: 'IN_TRANSIT',
  MINING_PROBE_LANDER: 'ORBITING_BODY',
};

function repairAttempts(value: unknown): Readonly<Record<string, number>> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, count]) => typeof count === 'number' && Number.isInteger(count) && count >= 0
    )
  ) as Record<string, number>;
}

const isWholeNumber = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value);

const isParams = (value: unknown): boolean =>
  isRecord(value) && Object.values(value).every(isWholeNumber);

/** An active run whose saved parameters are not whole numbers falls back to the defaults. */
function repairActive(active: UnknownRecord): UnknownRecord {
  return active.params === undefined || isParams(active.params)
    ? active
    : omitKey(active, 'params');
}

interface RepairedMinigames {
  readonly minigames: UnknownRecord;
  /** An active run existed but its game is unknown. */
  readonly lostActiveGame: boolean;
}

/**
 * Minigame kinds are append-only: renaming or removing one is a save migration. A saved run whose
 * `active.kind` or `lastResult.kind` is unknown loses that run and goes back to the phase before it.
 */
function repairMinigames(kinds: KnownKinds, minigames: unknown): RepairedMinigames {
  if (!isRecord(minigames)) return { minigames: { ...INITIAL_MINIGAMES }, lostActiveGame: false };
  const hadActive = minigames.active !== null && minigames.active !== undefined;
  const active = isRecord(minigames.active) && isKnownKind(kinds, minigames.active.kind);
  const result = isRecord(minigames.lastResult) && isKnownKind(kinds, minigames.lastResult.kind);
  return {
    lostActiveGame: hadActive && !active,
    minigames: {
      ...minigames,
      attempts: repairAttempts(minigames.attempts),
      active: active && isRecord(minigames.active) ? repairActive(minigames.active) : null,
      lastAssist: isRecord(minigames.lastAssist) ? minigames.lastAssist : null,
      ...(minigames.lastResult === undefined
        ? {}
        : { lastResult: result ? minigames.lastResult : null }),
    },
  };
}

/**
 * Save migration: ambush state moved from `pirates` to the replay-verified `minigames`, and the
 * retired UNSAFE_RECOVERY phase (a failed landing now returns the probe to orbit) maps to ORBITING_BODY.
 * The minigames block is repaired here so a bad or unknown entry never makes a save unloadable.
 */
export function withPirateDefaults(state: unknown, kinds: KnownKinds): unknown {
  if (!isRecord(state)) return state;
  const retired = ['ambushRemainingSeconds', 'evasionProgress', 'pirates'];
  const current = retired.reduce((acc, key) => omitKey(acc, key), state);
  const { minigames, lostActiveGame } = repairMinigames(kinds, current.minigames);
  const phase = current.gamePhase === 'UNSAFE_RECOVERY' ? 'ORBITING_BODY' : current.gamePhase;
  const lostPhase = lostActiveGame ? PHASE_AFTER_LOST_GAME[String(phase)] : undefined;
  return { ...current, minigames, gamePhase: lostPhase ?? phase };
}

/** Runs after `withPirateDefaults` repaired the block, so `active` is null or a known kind. */
export function isValidMinigamesState(value: unknown, kinds: KnownKinds): boolean {
  if (!isRecord(value) || !isRecord(value.attempts)) return false;
  const { active } = value;
  if (active === null) return true;
  return (
    isRecord(active) &&
    isKnownKind(kinds, active.kind) &&
    (active.params === undefined || isParams(active.params)) &&
    typeof active.key === 'string' &&
    Number.isInteger(active.attempt)
  );
}
