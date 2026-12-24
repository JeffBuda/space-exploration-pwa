/**
 * Pure deterministic offline delta engine for the Space Exploration PWA.
 *
 * Resolves elapsed offline milliseconds (`wakeTimestampMs - lastSavedTimestampMs`)
 * in a single deterministic pass: transit arrival (single active leg only), landed
 * idle mining combined with passive solar energy regeneration, and idle regen for
 * all other phases. Zero React, zero DOM, no `window` / `Date` / `Math.random` —
 * timestamps are passed in explicitly. The input `GameState` is never mutated;
 * arrays are only read or copied via `slice` / spread.
 */
import { learnHopCompleted } from './laneIntel';
import type { ExpiredContractNotice, GameState } from './gameStateMachine.types';
import { GAME_CONSTANTS } from './constants';
import { applyArrivalDiscovery } from './starMapDiscovery';
import { legsDoneAfterArrival } from './routeEngine';
import { autoLoadSavedCourse } from './savedCourse';
import { getElementBySymbol } from '@/lib/game';
import { advanceMiningTime } from './mining';
import { advanceContractsBySeconds, newlyExpiredNotices } from './gameStateMachine.contracts';
import { advanceProbesBySeconds } from './probeEngine';
import type { ProbeTurnEvaluator } from './probe.types';
import type { HackBotTurnEvaluator } from './hackBotTurn.types';
import { advanceFleetAndEconomy } from './fleetEconomy';
import { isMultiHopRouteCompletion, recordArrivalMilestones } from './milestoneTracker';

/**
 * Pure language-blind hook that simulates `elapsedSeconds` of AutoPylot + TICK progression
 * offline (injected by the shell/driver so `src/engine/` never imports `src/pybot/`).
 */
export type PyBotOfflineAdvancer = (
  state: GameState,
  elapsedSeconds: number,
  evaluateProbeTurn?: ProbeTurnEvaluator,
  evaluateHackBotTurn?: HackBotTurnEvaluator
) => GameState;
import { advanceColonyBuild } from './colony';
import { applyDockingFee, recordSystemVisit } from './financials';

// ── Thresholds ────────────────────────────────────────────────────────────────

/** Offline duration (ms) beyond which WelcomeBackModal is shown on wake. */
export const OFFLINE_WELCOME_BACK_THRESHOLD_MS = 60_000;

/** Seconds of offline time that count as "just now" (no resolution needed). */
const FRESH_RUN_LAST_SAVED_MS = 0;

// ── Result types ──────────────────────────────────────────────────────────────

export interface OfflineMinedResult {
  symbol: string;
  name: string;
  atomicNumber: number;
  units: number;
  /** First time this element entered the Codex (the away report stars it). */
  newlyDiscovered: boolean;
}

export interface OfflineSummary {
  /** Element mined while offline (LANDED_MINING only). */
  mined?: OfflineMinedResult;
  /** Node id arrived at after completing the single active hop (IN_TRANSIT only). */
  arrivedAt?: string;
  /** Seconds left on the active hop when it was not completed offline. */
  transitRemainingSeconds?: number;
  /** Whole EN units restored by passive solar regeneration. */
  energyRecharged: number;
  /** Whether the 118th element was mined offline (codex completed). */
  codexVictory?: boolean;
  /** Contracts whose timer ran out while the app was closed (deposits forfeited). */
  expiredContracts?: readonly ExpiredContractNotice[];
  /** Whole credits of hourly maintenance billed while away. */
  maintenanceBilledCredits?: number;
  /** Hours of maintenance billed while away. */
  hoursBilled?: number;
  /** Whole credits of scheduled loan payments deducted while away. */
  loanPaidCredits?: number;
  /** Whole credits of colony profit-share income settled while away. */
  colonyIncomeCredits?: number;
  /** Whether the run ended in bankruptcy while away. */
  bankruptcy?: boolean;
}

export interface OfflineResolution {
  state: GameState;
  showWelcomeBack: boolean;
  elapsedMs: number;
  elapsedSeconds: number;
  summary: OfflineSummary;
}

// ── Pure helpers ──────────────────────────────────────────────────────────────

/**
 * Format elapsed seconds as `DD:HH:MM:SS`. Days are zero-padded to two digits
 * but never truncated, so arbitrarily long offline stays fit the same format.
 */
export function formatElapsedDuration(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (
    String(d).padStart(2, '0') +
    ':' +
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0')
  );
}

/**
 * Format elapsed seconds as human-readable `Xd Yh Zm Ws`.
 * Omits zero units for cleaner display.
 */
export function formatElapsedDurationDHMS(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [
    ...(d > 0 ? [`${d}d`] : []),
    ...(h > 0 ? [`${h}h`] : []),
    ...(m > 0 ? [`${m}m`] : []),
    ...(s > 0 || (d === 0 && h === 0 && m === 0) ? [`${s}s`] : []),
  ];
  return parts.join(' ');
}

function applyOfflinePyBot(state: GameState, elapsedSeconds: number): GameState {
  if (state.pybot.mode !== 'ACTIVE') return state;
  if (state.gamePhase === 'END_GAME') {
    return { ...state, pybot: { ...state.pybot, mode: 'ENDED', offlineSeconds: 0 } };
  }
  if (elapsedSeconds <= 0) return state;
  return { ...state, pybot: { ...state.pybot, offlineSeconds: elapsedSeconds } };
}

/** Passive solar regeneration: +1.0 EN/min, clamped at maxEnergy. */
function applySolarRegen(state: GameState, idleSeconds: number): GameState {
  const regen = Math.floor((idleSeconds / 60) * GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN);
  if (regen <= 0) return state;
  return {
    ...state,
    currentEnergy: Math.min(state.maxEnergy, state.currentEnergy + regen),
  };
}

/**
 * Whole-integer idle mining for the currently selected element, resolved by the
 * same engine timer the foreground uses (`advanceMiningTime`), so partial-cycle
 * progress carries over instead of being discarded.
 */
function applyOfflineMining(
  state: GameState,
  elapsedSeconds: number
): {
  state: GameState;
  mined?: OfflineMinedResult;
  codexVictory: boolean;
} {
  const symbol = state.miningElement;
  const element = symbol ? getElementBySymbol(symbol) : undefined;
  if (!symbol || !element || elapsedSeconds <= 0) return { state, codexVictory: false };

  // Offline discoveries get no full-screen reveal: keep the live reveal slot as it was.
  const next: GameState = {
    ...advanceMiningTime(state, elapsedSeconds),
    lastDiscovery: state.lastDiscovery,
  };
  const units = (next.cargo[symbol] ?? 0) - (state.cargo[symbol] ?? 0);
  if (units <= 0) return { state: next, codexVictory: false };

  const mined: OfflineMinedResult = {
    symbol: element.symbol,
    name: element.name,
    atomicNumber: element.atomicNumber,
    units,
    newlyDiscovered: !state.discoveredElementIds.includes(element.atomicNumber),
  };
  const codexVictory =
    next.gamePhase === 'END_GAME' &&
    state.gamePhase !== 'END_GAME' &&
    next.endGameOutcome?.outcome === 'CODEX_VICTORY';
  return { state: next, mined, codexVictory };
}

// ── Offline resolution ────────────────────────────────────────────────────────

function summarizeOfflineLedgerDelta(before: GameState, after: GameState): Partial<OfflineSummary> {
  const newEntries = after.financialLedger.slice(before.financialLedger.length);
  const maintenance = newEntries
    .filter((entry) => entry.kind === 'MAINTENANCE_BILL')
    .reduce((sum, entry) => sum + Math.abs(entry.deltaCredits), 0);
  const hoursBilled = newEntries.filter((entry) => entry.kind === 'MAINTENANCE_BILL').length;
  const colonyIncome = newEntries
    .filter((entry) => entry.kind === 'COLONY_PAYOUT')
    .reduce((sum, entry) => sum + Math.max(0, entry.deltaCredits), 0);
  const loanPaid = newEntries
    .filter((entry) => entry.kind === 'LOAN_HOURLY_PAYMENT')
    .reduce((sum, entry) => sum + Math.abs(entry.deltaCredits), 0);
  return {
    ...(hoursBilled > 0 ? { hoursBilled, maintenanceBilledCredits: maintenance } : {}),
    ...(colonyIncome > 0 ? { colonyIncomeCredits: colonyIncome } : {}),
    ...(loanPaid > 0 ? { loanPaidCredits: loanPaid } : {}),
  };
}

function resolveWithActivePyBot(
  state: GameState,
  elapsedMs: number,
  elapsedSeconds: number,
  showWelcomeBack: boolean,
  evaluateProbeTurn: ProbeTurnEvaluator | undefined,
  advancePyBotOffline: PyBotOfflineAdvancer,
  evaluateHackBotTurn: HackBotTurnEvaluator | undefined
): OfflineResolution {
  const next = advancePyBotOffline(state, elapsedSeconds, evaluateProbeTurn, evaluateHackBotTurn);
  const expired = newlyExpiredNotices(state, next);
  const codexVictory =
    next.gamePhase === 'END_GAME' &&
    state.gamePhase !== 'END_GAME' &&
    next.endGameOutcome?.outcome === 'CODEX_VICTORY';
  const bankruptcy =
    next.gamePhase === 'END_GAME' &&
    state.gamePhase !== 'END_GAME' &&
    next.endGameOutcome?.outcome === 'BANKRUPTCY';
  const summary: OfflineSummary = {
    energyRecharged: Math.max(0, Math.round(next.currentEnergy - state.currentEnergy)),
    ...(next.currentLocationId !== state.currentLocationId
      ? { arrivedAt: next.currentLocationId }
      : {}),
    ...(next.gamePhase === 'IN_TRANSIT' && next.activeHop
      ? { transitRemainingSeconds: next.activeHop.remainingSeconds }
      : {}),
    ...(codexVictory ? { codexVictory: true } : {}),
    ...(bankruptcy ? { bankruptcy: true } : {}),
    ...(expired.length > 0 ? { expiredContracts: expired } : {}),
    ...summarizeOfflineLedgerDelta(state, next),
  };
  return { state: next, showWelcomeBack, elapsedMs, elapsedSeconds, summary };
}

function canRunOfflinePyBot(
  state: GameState,
  elapsedSeconds: number,
  advancePyBotOffline: PyBotOfflineAdvancer | undefined
): advancePyBotOffline is PyBotOfflineAdvancer {
  return (
    advancePyBotOffline !== undefined &&
    state.pybot.mode === 'ACTIVE' &&
    elapsedSeconds > 0 &&
    state.gamePhase !== 'INSTALL_GATE' &&
    state.gamePhase !== 'END_GAME'
  );
}

/**
 * Resolve one deterministic offline pass over `state`.
 *
 * `nowMs` is the wake timestamp and `lastSavedMs` the timestamp persisted when
 * the session last went hidden. A missing/zero `lastSavedMs` means a fresh run
 * (zero elapsed time, no WelcomeBackModal).
 *
 * `destinationHasSpaceport` decides whether a completed in-transit hop lands in
 * `SPACEPORT_WELCOME` or `STAR_SYSTEM_HUB`; the shell resolves this from the map
 * layer (the engine itself knows nothing about per-node spaceports).
 */
export function resolveOfflineProgression(
  state: GameState,
  nowMs: number,
  lastSavedMs: number,
  destinationHasSpaceport = false,
  evaluateProbeTurn?: ProbeTurnEvaluator,
  advancePyBotOffline?: PyBotOfflineAdvancer,
  evaluateHackBotTurn?: HackBotTurnEvaluator
): OfflineResolution {
  const elapsedMs = lastSavedMs > FRESH_RUN_LAST_SAVED_MS ? Math.max(0, nowMs - lastSavedMs) : 0;
  const elapsedSeconds = elapsedMs / 1000;
  const showWelcomeBack = elapsedMs > OFFLINE_WELCOME_BACK_THRESHOLD_MS;

  if (canRunOfflinePyBot(state, elapsedSeconds, advancePyBotOffline)) {
    return resolveWithActivePyBot(
      state,
      elapsedMs,
      elapsedSeconds,
      showWelcomeBack,
      evaluateProbeTurn,
      advancePyBotOffline,
      evaluateHackBotTurn
    );
  }

  // next is reassigned through phase-specific branches; the OfflineSummary below is a mutable
  // accumulator built up over the offline pass (both are intentional, encapsulated side effects).
  // eslint-disable-next-line functional/no-let
  let next: GameState = state;
  const summary: OfflineSummary = { energyRecharged: 0 };

  if (state.gamePhase === 'IN_TRANSIT') {
    const hop = state.activeHop;
    if (hop) {
      const remaining = Math.max(0, hop.remainingSeconds - elapsedSeconds);
      const warpSecondsElapsed = Math.min(elapsedSeconds, hop.remainingSeconds);

      // Same milestone rules as the live transit tick (see transitions applyTick).
      const warpedMilestones = {
        ...state.milestones,
        totalWarpSeconds: state.milestones.totalWarpSeconds + warpSecondsElapsed,
      };

      if (remaining <= 0) {
        // Complete at most the single active hop; remaining queued legs stay.
        next = {
          ...next,
          currentLocationId: hop.toNodeId,
          ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.toNodeId),
          routeLegsDone: legsDoneAfterArrival(state.activeRoute, state.routeLegsDone),
          activeHop: null,
          ambushTriggeredThisLeg: false,
          gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
          milestones: recordArrivalMilestones(
            warpedMilestones,
            hop.toNodeId,
            isMultiHopRouteCompletion(state.activeRoute, state.routeLegsDone)
          ),
        };
        next = recordSystemVisit(next, hop.toNodeId);
        next = autoLoadSavedCourse(learnHopCompleted(next, hop));
        if (destinationHasSpaceport)
          next = applyDockingFee(next, hop.toNodeId, state.elapsedSeconds + hop.remainingSeconds);
        // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
        summary.arrivedAt = hop.toNodeId;
        // Passive solar regen for any idle time left after arrival.
        const idleAfterArrival = elapsedSeconds - hop.remainingSeconds;
        if (idleAfterArrival > 0) {
          const before = next.currentEnergy;
          next = applySolarRegen(next, idleAfterArrival);
          // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
          summary.energyRecharged = next.currentEnergy - before;
        }
      } else {
        next = {
          ...next,
          activeHop: { ...hop, remainingSeconds: remaining },
          milestones: warpedMilestones,
        };
        // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
        summary.transitRemainingSeconds = remaining;
      }
    }
  } else if (state.gamePhase === 'LANDED_MINING') {
    const mining = applyOfflineMining(state, elapsedSeconds);
    next = mining.state;
    // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
    if (mining.mined) summary.mined = mining.mined;
    // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
    if (mining.codexVictory) summary.codexVictory = true;
    // Exotic Prospector is recorded by handleAdvanceMining, which offline mining also runs through.

    // Offline LANDED_MINING runs solar regeneration simultaneously with mining,
    // with no offline cap.
    const miningRegenBefore = next.currentEnergy;
    next = applySolarRegen(next, elapsedSeconds);
    // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
    summary.energyRecharged = next.currentEnergy - miningRegenBefore;
  } else {
    // All other idle / orbital / port states: passive solar regen only.
    const idleRegenBefore = state.currentEnergy;
    next = applySolarRegen(state, elapsedSeconds);
    // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
    summary.energyRecharged = next.currentEnergy - idleRegenBefore;
  }

  // Probes fly on through the whole offline stretch too, however many legs that is.
  next = advanceProbesBySeconds(next, elapsedSeconds, evaluateProbeTurn);

  // Colony establishment keeps accumulating while the app is closed.
  next = advanceColonyBuild(next, elapsedSeconds);

  // Maintenance bills by the hour through the whole stretch, exactly like live play.
  const settled = advanceFleetAndEconomy(next, evaluateHackBotTurn, elapsedSeconds);
  next = settled.state;
  const settledFields: Partial<OfflineSummary> = {
    ...(settled.summary.hoursSettled > 0
      ? {
          hoursBilled: settled.summary.hoursSettled,
          maintenanceBilledCredits: settled.summary.maintenanceExpenseCr,
        }
      : {}),
    ...(settled.summary.colonyIncomeCr > 0
      ? { colonyIncomeCredits: settled.summary.colonyIncomeCr }
      : {}),
    ...(settled.summary.loanPaymentCr > 0
      ? { loanPaidCredits: settled.summary.loanPaymentCr }
      : {}),
  };
  if (next.gamePhase === 'END_GAME' && next.endGameOutcome?.outcome === 'BANKRUPTCY') {
    // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
    summary.bankruptcy = true;
  }

  // Contract timers run through the whole offline stretch, whatever the phase.
  const aged = advanceContractsBySeconds(next, elapsedSeconds);
  const expired = newlyExpiredNotices(next, aged);
  // eslint-disable-next-line functional/immutable-data -- OfflineSummary is a mutable accumulator
  if (expired.length > 0) summary.expiredContracts = expired;

  return {
    state: applyOfflinePyBot(aged, elapsedSeconds),
    showWelcomeBack,
    elapsedMs,
    elapsedSeconds,
    summary: { ...summary, ...settledFields },
  };
}
