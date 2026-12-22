import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { traitsOf } from '@/engine/phaseTraits';
import { MAINTENANCE_INTERVAL_SECONDS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { timeToFullEnergySeconds } from '@/engine/energy';
import { cycleDurationForRarity, getElementBySymbol } from '@/lib/game';

/** Slice of game state the HUD stat chips read. */
export type HudStatsState = Pick<
  GameState,
  | 'gamePhase'
  | 'minigames'
  | 'activeRoute'
  | 'routeLegsDone'
  | 'activeHop'
  | 'activeContracts'
  | 'cargo'
  | 'currentLocationId'
  | 'universeNodes'
  | 'miningElement'
  | 'miningProgressSeconds'
  | 'discoveredElementIds'
  | 'probes'
  | 'currentEnergy'
  | 'maxEnergy'
  | 'pendingMaintenanceCredits'
  | 'hourlyRemainderSeconds'
>;

/** Where the plotted route ends: "Sol · 3 stops to Kepler". */
export interface HudRouteSynopsis {
  readonly fromName: string;
  /** Hops still to fly on the plotted route. */
  readonly stops: number;
  readonly destinationName: string;
}

/** The element being extracted and how far through its cycle the drill is. */
export interface HudMining {
  readonly symbol: string;
  readonly name: string;
  /** Whole percent of the current extraction cycle (0-99). */
  readonly percent: number;
}

/** Read-only counters shown beside Credits / Energy in the Top HUD. */
export interface HudStats {
  /** Energy capacity, for the "58/100" readout. */
  readonly maxEnergy: number;
  /** Whole game seconds until energy is full; 0 when it already is. */
  readonly timeToFullSeconds: number;
  /** Contracts currently held (Job Board slots in use). */
  readonly contractCount: number;
  /** 1-based leg of the plotted route being flown / flown next; absent with no route underway. */
  readonly routeLeg?: { readonly current: number; readonly total: number };
  /** Planet or moon the ship is orbiting, landing on or mining; absent in open system space. */
  readonly bodyName?: string;
  /** Current system → plotted route destination; absent with no route plotted. */
  readonly routeSynopsis?: HudRouteSynopsis;
  /** Element being mined and cycle progress; present only while landed and extracting. */
  readonly mining?: HudMining;
  /** Codex progress: elements discovered of the total. */
  readonly codex?: { readonly discovered: number; readonly total: number };
  /** Unmanned probes on board (bought, not yet launched): total recon + per-tier counts. */
  readonly probes?: {
    readonly recon: number;
    readonly survey: number;
    readonly recon_mk1?: number;
    readonly recon_mk2?: number;
    readonly recon_mk3?: number;
  };
  /** Maintenance accrued since the last hourly bill, with time left until it is due. */
  readonly maintenance?: { readonly pendingCredits: number; readonly secondsUntilBill: number };
}

function resolveRouteLeg(state: HudStatsState): HudStats['routeLeg'] {
  const done = state.routeLegsDone ?? 0;
  const inFlight = state.activeHop === null ? 0 : 1;
  const legs = inFlight + state.activeRoute.length;
  const underway = inFlight === 1 || done > 0;
  if (!underway || legs === 0) return undefined;
  return { current: done + 1, total: done + legs };
}

function systemName(state: HudStatsState, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

function resolveRouteSynopsis(state: HudStatsState): HudStats['routeSynopsis'] {
  const inFlightId = state.activeHop?.toNodeId;
  const destinationId = state.activeRoute.at(-1) ?? inFlightId;
  if (destinationId === undefined) return undefined;
  return {
    fromName: systemName(state, state.currentLocationId),
    stops: state.activeRoute.length + (inFlightId === undefined ? 0 : 1),
    destinationName: systemName(state, destinationId),
  };
}

function resolveMining(state: HudStatsState): HudStats['mining'] {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  if (state.gamePhase !== 'LANDED_MINING' || !element) return undefined;
  const cycle = cycleDurationForRarity(element.rarity);
  const ratio = cycle > 0 ? state.miningProgressSeconds / cycle : 0;
  return {
    symbol: element.symbol,
    name: element.name,
    percent: Math.floor(Math.min(0.99, Math.max(0, ratio)) * 100),
  };
}

/**
 * HUD counters derived from engine state. `bodyName` is the display name of the
 * selected body; it is surfaced only in phases where the ship is at that body.
 */
export function resolveHudStats(state: HudStatsState, bodyName?: string): HudStats {
  return {
    maxEnergy: state.maxEnergy,
    timeToFullSeconds: Math.ceil(timeToFullEnergySeconds(state)),
    contractCount: state.activeContracts.length,
    routeLeg: resolveRouteLeg(state),
    bodyName: traitsOf(state).onBody ? bodyName : undefined,
    routeSynopsis: resolveRouteSynopsis(state),
    mining: resolveMining(state),
    codex: { discovered: state.discoveredElementIds.length, total: TOTAL_CODEX_ELEMENTS },
    probes: {
      recon: state.probes.recon_mk1 + state.probes.recon_mk2 + state.probes.recon_mk3,
      survey: 0,
      recon_mk1: state.probes.recon_mk1,
      recon_mk2: state.probes.recon_mk2,
      recon_mk3: state.probes.recon_mk3,
    },
    maintenance: {
      pendingCredits: state.pendingMaintenanceCredits,
      secondsUntilBill:
        MAINTENANCE_INTERVAL_SECONDS -
        (state.hourlyRemainderSeconds % MAINTENANCE_INTERVAL_SECONDS),
    },
  };
}
