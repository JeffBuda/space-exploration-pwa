/**
 * The End Game run-summary card as plain props, built in the lib layer so the
 * screen component only renders (components may not import engine logic).
 */
import { formatElapsedDurationDHMS } from '@/engine/offlineProgression';
import type { GameState } from '@/engine/gameStateMachine.types';

export interface EndGameSummary {
  readonly seed: string;
  readonly discoveredCount: number;
  /** Atomic numbers discovered, for the screenshot periodic table. */
  readonly discoveredElementIds: readonly number[];
  readonly systemsVisited: number;
  readonly bodiesLanded: number;
  readonly contractsCompleted: number;
  readonly totalCreditsEarned: number;
  /** Principal borrowed from spaceport banks over the whole run. */
  readonly totalLoanBorrowedCredits: number;
  readonly durationLabel: string;
  /** A `DEBUG_*` command ran this run, so the end screens say debug mode was enabled. */
  readonly debugCommandUsed: boolean;
  /** PyBot dispatched at least one command during this run. */
  readonly pybotAssisted: boolean;
}

export function buildEndGameSummary(state: GameState): EndGameSummary {
  return {
    seed: state.originalSeed,
    discoveredCount: state.discoveredElementIds.length,
    discoveredElementIds: [...state.discoveredElementIds],
    systemsVisited: state.visitedSystemIds.length,
    bodiesLanded: state.landedBodyIds.length,
    contractsCompleted: state.contractsCompletedCount,
    totalCreditsEarned: Math.floor(state.totalCreditsEarned),
    totalLoanBorrowedCredits: Math.floor(state.totalLoanBorrowedCredits),
    durationLabel: formatElapsedDurationDHMS(state.totalElapsedSeconds || state.elapsedSeconds),
    debugCommandUsed: state.debug.commandUsed === true,
    pybotAssisted: state.pybot.counters.commandsSent > 0,
  };
}
