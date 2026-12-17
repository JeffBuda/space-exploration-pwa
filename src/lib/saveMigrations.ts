import { deadlineBucketForSeconds } from '@/engine/contractEngine';
import { INITIAL_DEBUG } from '@/engine/gameStateMachine.minigameDebug';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import type { PhaseTraits } from '@/engine/minigames/minigame.types';
import type { GameState } from '@/engine/gameStateMachine.types';
import { dockingFeeForNode } from '@/engine/financials';
import { generatePortMarkets } from '@/engine/portMarkets';
import type { StarNode } from '@/engine/mapTypes';
import { DEFAULT_BANKRUPTCY_CREDIT_LIMIT } from '@/engine/constants';
import { lookup, omitKey } from '@/lib/records';

import { isFiniteNumber, isRecord, type UnknownRecord } from './saveGuards';
import { withUniqueLoanIds } from './saveLoanState';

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
 * Save migration: `debug` is new, so an old save gets the untuned default. A saved one keeps the
 * overrides of known games and its `commandUsed` flag, and recomputes `tuned`. A tuned save used a
 * debug command before the flag existed, so it counts as used.
 */
function repairDebug(kinds: KnownKinds, debug: unknown): UnknownRecord {
  const saved = isRecord(debug) && isRecord(debug.minigameTuning) ? debug.minigameTuning : {};
  const minigameTuning = Object.fromEntries(
    Object.entries(saved)
      .filter(([kind]) => isKnownKind(kinds, kind))
      .map(([kind, params]) => [kind, repairTuningParams(params)])
  );
  const tuned = Object.values(minigameTuning).some((params) => Object.keys(params).length > 0);
  const commandUsed = (isRecord(debug) && debug.commandUsed === true) || tuned;
  return { ...INITIAL_DEBUG, minigameTuning, tuned, commandUsed };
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
      ...(minigames.pendingResult === undefined
        ? {}
        : {
            pendingResult: isUsablePending(kinds, minigames.pendingResult, active)
              ? minigames.pendingResult
              : null,
          }),
    },
  };
}

const activeKindOf = (minigames: UnknownRecord): unknown =>
  isRecord(minigames.active) ? minigames.active.kind : undefined;

/** A held result whose game is gone can never be applied, so it is dropped like an unknown `lastResult`. */
const isUsablePending = (kinds: KnownKinds, value: unknown, activeUsable: boolean): boolean =>
  activeUsable &&
  isRecord(value) &&
  isRecord(value.result) &&
  isKnownKind(kinds, value.result.kind) &&
  typeof value.result.won === 'boolean' &&
  typeof value.result.finalMode === 'string';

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
    return {
      minigames: {
        ...minigames,
        active: null,
        ...(minigames.pendingResult === undefined ? {} : { pendingResult: null }),
      },
      gamePhase: home,
    };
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
  if (value.pendingResult !== undefined && value.pendingResult !== null) {
    if (!isUsablePending(kinds, value.pendingResult, isRecord(value.active))) return false;
  }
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

/** Save migration: runs saved before pirate lane intel know no lanes either way. */
export function withLaneIntelDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    knownPirateEdgeIds: legacy.knownPirateEdgeIds ?? [],
    knownClearEdgeIds: legacy.knownClearEdgeIds ?? [],
  };
}

/**
 * Save migration: the landing descent phase and its countdown are gone — landing starts the
 * probe lander at once. A run saved mid-descent is back in orbit at its body, ready to land again.
 */
export function withDescentRemoved(state: unknown): unknown {
  if (!isRecord(state)) return state;
  return {
    ...omitKey(state, 'descentRemainingSeconds'),
    gamePhase: state.gamePhase === 'LANDING_APPROACH' ? 'ORBITING_BODY' : state.gamePhase,
  };
}

/**
 * Save migration: the orbital scan countdown is gone — accepting a scan now starts the
 * Orbital Planet Scanr, and only a win marks the body scanned. A run saved mid-countdown
 * is back at the scan offer, unscanned unless a scan had already completed.
 */
export function withScanTimerRemoved(state: unknown): unknown {
  if (!isRecord(state)) return state;
  return omitKey(state, 'scanRemainingSeconds');
}

/** Save migration: runs saved before the discovery reveal have no `lastDiscovery`. */
export function withDiscoveryDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return { ...legacy, lastDiscovery: legacy.lastDiscovery ?? null };
}

function isStarNodeMap(value: unknown): value is Readonly<Record<string, StarNode>> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (node) =>
        isRecord(node) &&
        Array.isArray(node.resourceHints) &&
        isFiniteNumber(node.x) &&
        isFiniteNumber(node.y) &&
        typeof node.hasSpaceport === 'boolean'
    )
  );
}

/**
 * Saves from before Spaceport markets get the markets their seed and nodes generate, the same
 * ones a new run of that seed produces. Anything else is left for the save validator to reject.
 */
export function withPortMarketDefaults(state: unknown): unknown {
  if (!isRecord(state) || state.portMarkets !== undefined) return state;
  if (typeof state.originalSeed !== 'string' || !isStarNodeMap(state.universeNodes)) return state;
  return {
    ...state,
    portMarkets: generatePortMarkets({
      originalSeed: state.originalSeed,
      universeNodes: state.universeNodes,
    }),
  };
}

/**
 * Contracts accepted before deadline buckets existed carry `riskTier` instead of
 * `deadlineBucket`: derive the bucket from the time limit and drop the old field.
 */
function migrateActiveContracts(value: unknown): unknown {
  if (!Array.isArray(value)) return value ?? [];
  return value.map((entry: unknown) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    const contract: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
    delete contract.riskTier;
    if (typeof contract.deadlineBucket === 'string') return contract;
    const limit = typeof contract.timeLimitSeconds === 'number' ? contract.timeLimitSeconds : null;
    return { ...contract, deadlineBucket: deadlineBucketForSeconds(limit) };
  });
}

/**
 * Save migration: runs saved before the Job Board shipped have no contract fields.
 * Default them so those saves keep loading instead of resetting to a fresh run.
 */
export function withContractDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    activeContracts: migrateActiveContracts(legacy.activeContracts),
    recentExpiredContracts: legacy.recentExpiredContracts ?? [],
    elapsedSeconds: legacy.elapsedSeconds ?? 0,
  };
}

/**
 * Save migration: runs saved before unmanned probes shipped have no probe fields.
 * Default them so those saves keep loading instead of resetting to a fresh run.
 */
export function withProbeDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    probes: legacy.probes ?? { recon: 0, survey: 0 },
    activeProbes: legacy.activeProbes ?? [],
    latestRetiredProbeNotice: legacy.latestRetiredProbeNotice ?? null,
    probeChartedEdgeIds: legacy.probeChartedEdgeIds ?? [],
  };
}

/** Saves from before departure moved the destination out of the saved course kept it as the first stop. */
export function withDepartedDestination(state: unknown): unknown {
  if (!isRecord(state) || !isRecord(state.activeHop)) return state;
  const route = state.activeRoute;
  if (!Array.isArray(route) || route[0] !== state.activeHop.toNodeId) return state;
  return { ...state, activeRoute: route.slice(1) };
}

const finiteOr = (value: unknown, fallback: number): number =>
  isFiniteNumber(value) ? value : fallback;

const arrayOrEmpty = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const LEGACY_VICTORY_OUTCOME = {
  outcome: 'CODEX_VICTORY',
  reason: 'CODEX_VICTORY',
  headline: 'Codex Complete',
  narrative:
    'All 118 elements logged. The Star Codex is yours, Captain — chart on in Endless Mode, or begin a new galaxy.',
} as const;

/** Backfill deterministic docking fees on nodes from before fees existed. */
function withDockingFees(state: UnknownRecord): UnknownRecord['universeNodes'] {
  if (!isRecord(state.universeNodes)) return state.universeNodes;
  const seed = typeof state.originalSeed === 'string' ? state.originalSeed : '';
  return Object.fromEntries(
    Object.entries(state.universeNodes).map(([id, node]) => {
      if (!isRecord(node) || typeof node.dockingFeeCredits === 'number') return [id, node];
      const fee = dockingFeeForNode(seed, {
        id: typeof node.id === 'string' ? node.id : id,
        x: finiteOr(node.x, 0),
        y: finiteOr(node.y, 0),
        hasSpaceport: node.hasSpaceport === true,
      });
      return [id, { ...node, dockingFeeCredits: fee }];
    })
  );
}

/**
 * Save migration: runs saved before ship finances shipped have no ledger, alerts,
 * bankruptcy limit or run stats. Also maps the retired CODEX_VICTORY phase onto
 * END_GAME and backfills deterministic docking fees onto spaceport nodes.
 */
export function withFinancialDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const wasVictory = state.gamePhase === 'END_GAME' || state.gamePhase === 'CODEX_VICTORY';
  const visited = arrayOrEmpty(state.visitedSystemIds);
  return {
    ...state,
    universeNodes: withDockingFees(state),
    gamePhase: wasVictory ? 'END_GAME' : state.gamePhase,
    endGameOutcome: state.endGameOutcome ?? (wasVictory ? LEGACY_VICTORY_OUTCOME : null),
    maintenanceElapsedSeconds: finiteOr(state.maintenanceElapsedSeconds, 0),
    pendingMaintenanceCredits: finiteOr(state.pendingMaintenanceCredits, 0),
    financialLedger: arrayOrEmpty(state.financialLedger),
    triggeredFinancialAlertIds: arrayOrEmpty(state.triggeredFinancialAlertIds),
    financialAlerts: arrayOrEmpty(state.financialAlerts),
    bankruptcyCreditLimit: finiteOr(state.bankruptcyCreditLimit, DEFAULT_BANKRUPTCY_CREDIT_LIMIT),
    totalCreditsEarned: finiteOr(state.totalCreditsEarned, 0),
    totalElapsedSeconds: finiteOr(state.totalElapsedSeconds, finiteOr(state.elapsedSeconds, 0)),
    visitedSystemIds:
      visited.length > 0
        ? visited
        : [typeof state.currentLocationId === 'string' ? state.currentLocationId : 'sol'],
    landedBodyIds: arrayOrEmpty(state.landedBodyIds),
    contractsCompletedCount: finiteOr(state.contractsCompletedCount, 0),
    activeLoans: withUniqueLoanIds(arrayOrEmpty(state.activeLoans)),
    totalLoanBorrowedCredits: finiteOr(state.totalLoanBorrowedCredits, 0),
  };
}

/** Shape check for the financial block, run after `withFinancialDefaults` filled the gaps. */
export function isValidFinancialState(state: Partial<GameState>): boolean {
  if (
    !isFiniteNumber(state.maintenanceElapsedSeconds) ||
    !isFiniteNumber(state.pendingMaintenanceCredits) ||
    !isFiniteNumber(state.bankruptcyCreditLimit) ||
    !isFiniteNumber(state.totalCreditsEarned) ||
    !isFiniteNumber(state.totalElapsedSeconds) ||
    !isFiniteNumber(state.contractsCompletedCount)
  )
    return false;
  if (!Array.isArray(state.financialLedger) || !Array.isArray(state.financialAlerts)) return false;
  if (!Array.isArray(state.triggeredFinancialAlertIds)) return false;
  if (!Array.isArray(state.visitedSystemIds) || !Array.isArray(state.landedBodyIds)) return false;
  const ledgerOk = state.financialLedger.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry.kind === 'string' &&
      isFiniteNumber(entry.deltaCredits) &&
      isFiniteNumber(entry.balanceAfter)
  );
  return ledgerOk;
}

/** Runs after `withPirateDefaults` repaired the block, so every override is a whole number of a known game. */
export function isValidDebugState(value: unknown, kinds: KnownKinds): boolean {
  if (!isRecord(value) || typeof value.tuned !== 'boolean' || !isRecord(value.minigameTuning)) {
    return false;
  }
  if (typeof value.commandUsed !== 'boolean') return false;
  return Object.entries(value.minigameTuning).every(
    ([kind, params]) => isKnownKind(kinds, kind) && isParams(params)
  );
}
