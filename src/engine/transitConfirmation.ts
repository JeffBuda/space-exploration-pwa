/**
 * Pre-departure transit confirmation math (pure). `ENGAGE_WARP` charges the
 * upfront expense this module derives, so the modal, the headless autopilot
 * and StarBot all see the same price for the same hop. Never mutates state.
 */
import { lookup } from '@/lib/records';
import { formatDuration } from '@/lib/game';
import {
  HOURLY_MAINTENANCE_COST_CR,
  TRANSIT_EXPENSE_CR_PER_HOUR,
  TRANSIT_LOW_ENERGY_RESERVE_FRACTION,
} from './constants';
import { laneRisk } from './laneIntel';
import { findLaneEdge } from './pirates';
import type {
  GameState,
  TransitConfirmationVariant,
  TransitConfirmationView,
  TransitLegInput,
} from './gameStateMachine.types';

/**
 * Whole credits charged upfront for a hop of `travelDurationSeconds`: the
 * per-hour transit operating rate prorated by duration, minimum 1 CR for any
 * positive-duration hop so short jumps still carry weight. Zero for no hop.
 */
export function calculateTransitExpenseCredits(travelDurationSeconds: number): number {
  if (!Number.isFinite(travelDurationSeconds) || travelDurationSeconds <= 0) return 0;
  const prorated = Math.floor((travelDurationSeconds / 3600) * TRANSIT_EXPENSE_CR_PER_HOUR);
  return Math.max(1, prorated);
}

type TransitViewState = Pick<
  GameState,
  | 'currentLocationId'
  | 'universeNodes'
  | 'universeEdges'
  | 'currentEnergy'
  | 'maxEnergy'
  | 'credits'
  | 'bankruptcyCreditLimit'
  | 'activeContracts'
  | 'knownPirateEdgeIds'
  | 'knownClearEdgeIds'
>;

function nameOf(state: TransitViewState, nodeId: string): string {
  return lookup(state.universeNodes, nodeId)?.name ?? nodeId;
}

function nearestContractSeconds(state: TransitViewState): number | null {
  const timed = state.activeContracts
    .map((contract) => contract.remainingSeconds)
    .filter((seconds): seconds is number => seconds !== null);
  return timed.length === 0 ? null : Math.min(...timed);
}

interface PirateRisk {
  readonly hasPirateRisk: boolean;
  readonly pirateLaneKnown: boolean;
}

/** Player-known risk only: Sol-origin legs are immune, known-clear lanes are safe. */
function pirateRiskOf(state: TransitViewState, leg: TransitLegInput): PirateRisk {
  const fromNodeId = leg.fromNodeId ?? state.currentLocationId;
  if (fromNodeId === 'sol') return { hasPirateRisk: false, pirateLaneKnown: false };
  const edge = findLaneEdge(state.universeEdges, fromNodeId, leg.toNodeId);
  const risk = edge ? laneRisk(state, edge.id) : 'unknown';
  return { hasPirateRisk: risk !== 'clear', pirateLaneKnown: risk === 'pirated' };
}

function classifyVariant(flags: {
  energyShortfall: number;
  isDebtWarning: boolean;
  isLowEnergy: boolean;
  isCreditStrained: boolean;
}): TransitConfirmationVariant {
  if (flags.energyShortfall > 0) return 'insufficient_energy';
  if (flags.isDebtWarning) return 'debt_warning';
  if (flags.isLowEnergy && flags.isCreditStrained) return 'both_low';
  if (flags.isLowEnergy) return 'low_energy';
  if (flags.isCreditStrained) return 'low_credits';
  return 'standard';
}

/** The confirmation breakdown and projected post-departure snapshot for one leg. */
export function buildTransitConfirmationViewModel(
  state: TransitViewState,
  leg: TransitLegInput
): TransitConfirmationView {
  const fromNodeId = leg.fromNodeId ?? state.currentLocationId;
  const upfrontExpenseCredits = calculateTransitExpenseCredits(leg.durationSeconds);
  const currentCredits = Math.floor(state.credits);
  const projectedCreditsAfterDeparture = currentCredits - upfrontExpenseCredits;
  const projectedEnergyAfterLaunch = state.currentEnergy - leg.energyCost;
  const energyShortfall =
    state.currentEnergy < leg.energyCost ? Math.ceil(leg.energyCost - state.currentEnergy) : 0;
  const isLowEnergy =
    energyShortfall === 0 &&
    projectedEnergyAfterLaunch < TRANSIT_LOW_ENERGY_RESERVE_FRACTION * state.maxEnergy;
  const isDebtWarning = projectedCreditsAfterDeparture < state.bankruptcyCreditLimit;
  const isCreditStrained =
    isDebtWarning ||
    projectedCreditsAfterDeparture < 0 ||
    projectedCreditsAfterDeparture < HOURLY_MAINTENANCE_COST_CR * 2;
  const { hasPirateRisk, pirateLaneKnown } = pirateRiskOf(state, leg);
  return {
    currentSystemName: nameOf(state, fromNodeId),
    destinationSystemName: nameOf(state, leg.toNodeId),
    travelDurationSeconds: leg.durationSeconds,
    travelDuration: formatDuration(Math.max(0, Math.floor(leg.durationSeconds))),
    energyCost: leg.energyCost,
    currentEnergy: state.currentEnergy,
    projectedEnergyAfterLaunch,
    upfrontExpenseCredits,
    currentCredits,
    projectedCreditsAfterDeparture,
    energyShortfall,
    variant: classifyVariant({ energyShortfall, isDebtWarning, isLowEnergy, isCreditStrained }),
    canDepart: energyShortfall === 0 && !isDebtWarning,
    isLowEnergy,
    isCreditStrained,
    isDebtWarning,
    nearestContractRemainingSeconds: nearestContractSeconds(state),
    hasPirateRisk,
    pirateLaneKnown,
  };
}
