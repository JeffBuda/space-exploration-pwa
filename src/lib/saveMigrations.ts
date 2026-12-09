import { INITIAL_DEBUG } from '@/engine/gameStateMachine.minigameDebug';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import type { PhaseTraits } from '@/engine/minigames/minigame.types';
import { lookup, omitKey } from '@/lib/records';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The kinds of the games the build ships; a save naming any other kind is repaired. */
export type KnownKinds = ReadonlySet<string>;

const isKnownKind = (kinds: KnownKinds, kind: unknown): boolean =>
  typeof kind === 'string' && kinds.has(kind);

/** A game that once had its own phase: the phase it had, and the traits its run carries on MINIGAME. */
export interface LegacyPhaseGame {
  readonly kind: string;
  readonly traits: PhaseTraits;
}

export type LegacyPhaseGames = Readonly<Record<string, LegacyPhaseGame>>;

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

const isCourse = (value: unknown): boolean =>
  isRecord(value) && Object.values(value).every((fact) => typeof fact === 'string');

const TRAIT_FLAGS = ['onBody', 'routeLocked', 'inTransitFamily'];

const isTraits = (value: unknown): boolean =>
  isRecord(value) &&
  (value.cadence === 'IDLE' || value.cadence === 'TIMED') &&
  TRAIT_FLAGS.every((flag) => typeof value[flag] === 'boolean');

/** Optional fields of an active run and how to tell a saved value is usable; an unusable one falls back to the default. */
const OPTIONAL_ACTIVE_FIELDS: Readonly<Record<string, (value: unknown) => boolean>> = {
  params: isParams,
  course: isCourse,
  traits: isTraits,
  subject: (value) => typeof value === 'string',
  practice: (value) => isRecord(value) && typeof value.origin === 'string',
};

const fieldIsUsable = (active: UnknownRecord, field: string, usable: (v: unknown) => boolean) =>
  active[field] === undefined || usable(active[field]);

function repairActive(active: UnknownRecord): UnknownRecord {
  return Object.entries(OPTIONAL_ACTIVE_FIELDS).reduce(
    (repaired, [field, usable]) =>
      fieldIsUsable(repaired, field, usable) ? repaired : omitKey(repaired, field),
    active
  );
}

/** The whole-number overrides of one game; anything else is dropped (the range is checked when a run starts). */
const repairTuningParams = (params: unknown): UnknownRecord =>
  isRecord(params)
    ? Object.fromEntries(Object.entries(params).filter(([, value]) => isWholeNumber(value)))
    : {};

/**
 * Save migration: `debug` is new, so an old save gets the untuned default. A saved one keeps only the
 * overrides of known games and recomputes `tuned` from them.
 */
function repairDebug(kinds: KnownKinds, debug: unknown): UnknownRecord {
  const saved = isRecord(debug) && isRecord(debug.minigameTuning) ? debug.minigameTuning : {};
  const minigameTuning = Object.fromEntries(
    Object.entries(saved)
      .filter(([kind]) => isKnownKind(kinds, kind))
      .map(([kind, params]) => [kind, repairTuningParams(params)])
  );
  const tuned = Object.values(minigameTuning).some((params) => Object.keys(params).length > 0);
  return { ...INITIAL_DEBUG, minigameTuning, tuned };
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

const activeKindOf = (minigames: UnknownRecord): unknown =>
  isRecord(minigames.active) ? minigames.active.kind : undefined;

/** The phase of a ship whose game is gone: still on its hop, at its body, or in the system. */
function phaseWithoutGame(state: UnknownRecord): string {
  if (isRecord(state.activeHop)) return 'IN_TRANSIT';
  return typeof state.selectedBodyId === 'string' ? 'ORBITING_BODY' : 'STAR_SYSTEM_HUB';
}

/**
 * Save migration: a game that had its own phase now plays on the shared MINIGAME phase. A saved run
 * in that legacy phase with its game's `active` run becomes MINIGAME and the run gains the game's
 * traits. A legacy or MINIGAME phase with no usable run returns the player to the phase before it.
 */
function movedToMinigamePhase(
  state: UnknownRecord,
  repaired: RepairedMinigames,
  legacyPhases: LegacyPhaseGames
): { minigames: UnknownRecord; gamePhase: unknown } {
  const { minigames, lostActiveGame } = repaired;
  const phase = String(state.gamePhase);
  const legacy = lookup(legacyPhases, phase);
  const runKind = activeKindOf(minigames);
  if (legacy && runKind === legacy.kind && isRecord(minigames.active)) {
    const active = { traits: legacy.traits, ...minigames.active };
    return { minigames: { ...minigames, active }, gamePhase: 'MINIGAME' };
  }
  const stranded = legacy !== undefined || (phase === 'MINIGAME' && runKind === undefined);
  if (stranded) {
    const home = PHASE_AFTER_LOST_GAME[phase] ?? phaseWithoutGame(state);
    return { minigames: { ...minigames, active: null }, gamePhase: home };
  }
  const lostPhase = lostActiveGame ? PHASE_AFTER_LOST_GAME[phase] : undefined;
  return { minigames, gamePhase: lostPhase ?? state.gamePhase };
}

/**
 * Save migration: ambush state moved from `pirates` to the replay-verified `minigames`, and the
 * retired UNSAFE_RECOVERY phase (a failed landing now returns the probe to orbit) maps to ORBITING_BODY.
 * The minigames block is repaired here so a bad or unknown entry never makes a save unloadable.
 */
export function withPirateDefaults(
  state: unknown,
  kinds: KnownKinds,
  legacyPhases: LegacyPhaseGames = {}
): unknown {
  if (!isRecord(state)) return state;
  const retired = ['ambushRemainingSeconds', 'evasionProgress', 'pirates'];
  const current = retired.reduce((acc, key) => omitKey(acc, key), state);
  const repaired = repairMinigames(kinds, current.minigames);
  const phase = current.gamePhase === 'UNSAFE_RECOVERY' ? 'ORBITING_BODY' : current.gamePhase;
  const { minigames, gamePhase } = movedToMinigamePhase(
    { ...current, gamePhase: phase },
    repaired,
    legacyPhases
  );
  return { ...current, minigames, debug: repairDebug(kinds, current.debug), gamePhase };
}

/** Runs after `withPirateDefaults` repaired the block, so `active` is null or a known kind. */
export function isValidMinigamesState(value: unknown, kinds: KnownKinds): boolean {
  if (!isRecord(value) || !isRecord(value.attempts)) return false;
  const { active } = value;
  if (active === null) return true;
  return (
    isRecord(active) &&
    isKnownKind(kinds, active.kind) &&
    Object.entries(OPTIONAL_ACTIVE_FIELDS).every(([field, usable]) =>
      fieldIsUsable(active, field, usable)
    ) &&
    typeof active.key === 'string' &&
    Number.isInteger(active.attempt)
  );
}

/** Runs after `withPirateDefaults` repaired the block, so every override is a whole number of a known game. */
export function isValidDebugState(value: unknown, kinds: KnownKinds): boolean {
  if (!isRecord(value) || typeof value.tuned !== 'boolean' || !isRecord(value.minigameTuning)) {
    return false;
  }
  return Object.entries(value.minigameTuning).every(
    ([kind, params]) => isKnownKind(kinds, kind) && isParams(params)
  );
}
