import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';

/** Slice of game state the HUD stat chips read. */
export type HudStatsState = Pick<
  GameState,
  'gamePhase' | 'activeRoute' | 'routeLegsDone' | 'activeHop' | 'activeContracts' | 'cargo'
>;

/** Read-only counters shown beside Credits / Energy in the Top HUD. */
export interface HudStats {
  /** Contracts currently held (Job Board slots in use). */
  readonly contractCount: number;
  /** Distinct element symbols with at least one unit in the hold. */
  readonly cargoElementCount: number;
  /** 1-based leg of the plotted route being flown / flown next; absent with no route underway. */
  readonly routeLeg?: { readonly current: number; readonly total: number };
  /** Planet or moon the ship is orbiting, landing on or mining; absent in open system space. */
  readonly bodyName?: string;
}

const BODY_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'LANDED_MINING',
  'UNSAFE_RECOVERY',
]);

function resolveRouteLeg(state: HudStatsState): HudStats['routeLeg'] {
  const done = state.routeLegsDone ?? 0;
  const underway = state.activeHop !== null || done > 0;
  if (!underway || state.activeRoute.length === 0) return undefined;
  return { current: done + 1, total: done + state.activeRoute.length };
}

/**
 * HUD counters derived from engine state. `bodyName` is the display name of the
 * selected body; it is surfaced only in phases where the ship is at that body.
 */
export function resolveHudStats(state: HudStatsState, bodyName?: string): HudStats {
  return {
    contractCount: state.activeContracts.length,
    cargoElementCount: Object.values(state.cargo).filter((units) => units > 0).length,
    routeLeg: resolveRouteLeg(state),
    bodyName: BODY_PHASES.has(state.gamePhase) ? bodyName : undefined,
  };
}
