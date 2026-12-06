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
import type { GameState, MilestoneCounters } from './gameStateMachine.types';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from './constants';
import { cycleDurationForRarity, getElementBySymbol } from '@/lib/game';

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

/** Passive solar regeneration: +1.0 EN/min, clamped at maxEnergy. */
function applySolarRegen(state: GameState, idleSeconds: number): GameState {
  const regen = Math.floor((idleSeconds / 60) * GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN);
  if (regen <= 0) return state;
  return {
    ...state,
    currentEnergy: Math.min(state.maxEnergy, state.currentEnergy + regen),
  };
}

/** Log a newly discovered element atomic number, copy-on-write. */
function logDiscovery(state: GameState, atomicNumber: number): GameState {
  if (state.discoveredElementIds.includes(atomicNumber)) return state;
  return { ...state, discoveredElementIds: [...state.discoveredElementIds, atomicNumber] };
}

/**
 * Whole-integer idle mining for the currently selected element.
 * Cycles completed = floor(elapsedSeconds / element cycle seconds); carryover
 * seconds are not tracked in GameState, so a partial cycle yields no unit.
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
  if (!symbol || elapsedSeconds <= 0) return { state, codexVictory: false };

  const element = getElementBySymbol(symbol);
  if (!element) return { state, codexVictory: false };

  const cycleSeconds = cycleDurationForRarity(element.rarity);
  const completedCycles = Math.floor(elapsedSeconds / cycleSeconds);
  if (completedCycles <= 0) return { state, codexVictory: false };

  const current = state.cargo[symbol] ?? 0;
  let next: GameState = {
    ...state,
    cargo: { ...state.cargo, [symbol]: current + completedCycles },
  };
  next = logDiscovery(next, element.atomicNumber);

  let codexVictory = false;
  if (!next.endlessMode && next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    next = { ...next, gamePhase: 'CODEX_VICTORY' };
    codexVictory = true;
  }

  const mined: OfflineMinedResult = {
    symbol: element.symbol,
    name: element.name,
    atomicNumber: element.atomicNumber,
    units: completedCycles,
  };
  return { state: next, mined, codexVictory };
}

// ── Offline resolution ────────────────────────────────────────────────────────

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
  destinationHasSpaceport = false
): OfflineResolution {
  const elapsedMs = lastSavedMs > FRESH_RUN_LAST_SAVED_MS ? Math.max(0, nowMs - lastSavedMs) : 0;
  const elapsedSeconds = elapsedMs / 1000;
  const showWelcomeBack = elapsedMs > OFFLINE_WELCOME_BACK_THRESHOLD_MS;

  let next: GameState = state;
  const summary: OfflineSummary = { energyRecharged: 0 };

  if (state.gamePhase === 'IN_TRANSIT') {
    const hop = state.activeHop;
    if (hop) {
      const remaining = Math.max(0, hop.remainingSeconds - elapsedSeconds);
      const warpSecondsElapsed = Math.min(elapsedSeconds, hop.remainingSeconds);

      // Build updated milestones for transit.
      const updatedMilestones: MilestoneCounters = {
        ...state.milestones,
        totalWarpSeconds: state.milestones.totalWarpSeconds + warpSecondsElapsed,
        visitedNonSolSystem: state.milestones.visitedNonSolSystem || hop.toNodeId !== 'sol',
        multiHopCompleted: state.milestones.multiHopCompleted || state.activeRoute.length >= 2,
      };

      if (remaining <= 0) {
        // Complete at most the single active hop; remaining queued legs stay.
        next = {
          ...next,
          currentLocationId: hop.toNodeId,
          activeRoute: state.activeRoute.slice(1),
          activeHop: null,
          ambushTriggeredThisLeg: false,
          gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
          milestones: updatedMilestones,
        };
        summary.arrivedAt = hop.toNodeId;
        // Passive solar regen for any idle time left after arrival.
        const idleAfterArrival = elapsedSeconds - hop.remainingSeconds;
        if (idleAfterArrival > 0) {
          const before = next.currentEnergy;
          next = applySolarRegen(next, idleAfterArrival);
          summary.energyRecharged = next.currentEnergy - before;
        }
      } else {
        next = {
          ...next,
          activeHop: { ...hop, remainingSeconds: remaining },
          milestones: updatedMilestones,
        };
        summary.transitRemainingSeconds = remaining;
      }
    }
  } else if (state.gamePhase === 'LANDED_MINING') {
    const mining = applyOfflineMining(state, elapsedSeconds);
    next = mining.state;
    if (mining.mined) summary.mined = mining.mined;
    if (mining.codexVictory) summary.codexVictory = true;

    // Track Exotic Prospector achievement if mining Rare/Exotic element.
    const symbol = state.miningElement;
    if (symbol && elapsedSeconds > 0) {
      const element = getElementBySymbol(symbol);
      const isRareOrExotic =
        element &&
        (element.rarity === 'rare' || element.rarity === 'epic' || element.rarity === 'legendary');
      if (isRareOrExotic) {
        next = {
          ...next,
          milestones: {
            ...next.milestones,
            minedExoticOrRare: true,
          },
        };
      }
    }

    // Offline LANDED_MINING runs solar regeneration simultaneously with mining,
    // with no offline cap.
    const miningRegenBefore = next.currentEnergy;
    next = applySolarRegen(next, elapsedSeconds);
    summary.energyRecharged = next.currentEnergy - miningRegenBefore;
  } else {
    // All other idle / orbital / port states: passive solar regen only.
    const idleRegenBefore = state.currentEnergy;
    next = applySolarRegen(state, elapsedSeconds);
    summary.energyRecharged = next.currentEnergy - idleRegenBefore;
  }

  return { state: next, showWelcomeBack, elapsedMs, elapsedSeconds, summary };
}
