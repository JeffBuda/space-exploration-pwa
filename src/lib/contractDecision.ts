/**
 * Decision helpers for the Job Board: is a contract worth it (CR per EN), can I make it
 * (feasibility), can I afford it (accept gating lives in `contractView`), and what does
 * it want from me (status chip, plain-language tags). Pure — the engine still decides outcomes.
 */
import type { ActiveContract, ContractListing } from '@/engine/gameStateMachine.types';
import type { TripEstimate } from '@/lib/contractTrip';
import { formatDisplayNumber, formatWholeNumber } from './formatNumber';
import {
  formatContractTime,
  type ContractDecision,
  type Feasibility,
  type StatusChip,
} from '@/lib/contractView';

const TENTH = 10;
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

/** Reward per energy spent on the trip, to one decimal; null when the trip is unknown or free. */
export function crPerEnergy(reward: number, trip: TripEstimate | null): number | null {
  if (!trip || trip.energy <= 0) return null;
  return Math.round((reward / trip.energy) * TENTH) / TENTH;
}

export function crPerEnergyLabel(value: number | null): string {
  return value === null
    ? '— CR/EN'
    : `${formatDisplayNumber(value, { maximumFractionDigits: 1, minimumFractionDigits: 0 })} CR/EN`;
}

/** The known trip against the time allowed; no deadline always fits. */
export function assessFeasibility(
  trip: TripEstimate | null,
  allowedSeconds: number | null
): Feasibility {
  if (!trip) return { kind: 'unknown' };
  if (allowedSeconds === null) return { kind: 'ok', spareSeconds: null };
  const spare = allowedSeconds - trip.seconds;
  return spare >= 0 ? { kind: 'ok', spareSeconds: spare } : { kind: 'late', shortSeconds: -spare };
}

/** `19m 59s trip · 16m spare`, or why the trip does not fit. */
export function feasibilityLine(feasibility: Feasibility, trip: TripEstimate | null): string {
  if (feasibility.kind === 'unknown' || !trip) return 'Route not charted yet';
  const flight = `${formatContractTime(trip.seconds)} trip`;
  if (feasibility.kind === 'late') {
    return `${flight} · ${formatContractTime(feasibility.shortSeconds)} too slow`;
  }
  const spare = feasibility.spareSeconds;
  return spare === null
    ? `${flight} · no deadline`
    : `${flight} · ${formatContractTime(spare)} spare`;
}

function unitsOf(contract: Pick<ContractListing, 'kind' | 'elementQuantity'>): number {
  return contract.kind === 'passenger' ? 0 : (contract.elementQuantity ?? 0);
}

function needChip(need: number, canBuyHere: boolean): StatusChip {
  return {
    label: canBuyHere
      ? `Need ${formatWholeNumber(need)} · buy here`
      : `Need ${formatWholeNumber(need)}`,
    tone: 'caution',
  };
}

/** What an offered contract asks of the hold right now. */
export function listingStatus(
  listing: ContractListing,
  have: number,
  canBuyHere: boolean
): StatusChip {
  if (listing.kind === 'passenger') return { label: 'Passenger · no cargo', tone: 'neutral' };
  const need = unitsOf(listing) - have;
  return need <= 0 ? { label: 'In hold ✓', tone: 'success' } : needChip(need, canBuyHere);
}

/** The same question for an accepted contract; `ready` means Complete Delivery is pressable. */
export function activeStatus(contract: ActiveContract, have: number, ready: boolean): StatusChip {
  if (ready) return { label: 'Ready', tone: 'success' };
  if (contract.kind === 'passenger') return { label: 'On board', tone: 'neutral' };
  const need = unitsOf(contract) - have;
  return need <= 0 ? { label: 'In hold ✓', tone: 'success' } : needChip(need, false);
}

/** `Due in 20 min`, `Due in 3 h`, `Due in 2 d`, or `No deadline`. */
export function dueInLabel(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return 'No deadline';
  if (seconds < HOUR) return `Due in ${Math.ceil(seconds / MINUTE)} min`;
  if (seconds < DAY) return `Due in ${Math.ceil(seconds / HOUR)} h`;
  return `Due in ${Math.ceil(seconds / DAY)} d`;
}

const DISTANCE_WORDS = { local: 'Short hop', mid_range: 'Long trip', epic: 'Far haul' } as const;

/** Plain-language tags that replace the tier and bucket jargon. */
export function plainTags(listing: ContractListing, trip: TripEstimate | null): string[] {
  const distance = trip
    ? `${formatDisplayNumber(trip.lightYears, { maximumFractionDigits: 1, minimumFractionDigits: 0 })} LY`
    : `${formatWholeNumber(listing.hopCount)} hops`;
  const order =
    listing.kind === 'passenger'
      ? 'Passenger'
      : `Deliver ${formatWholeNumber(unitsOf(listing))} ${listing.elementSymbol ?? ''}`.trim();
  return [
    `${DISTANCE_WORDS[listing.distanceTier]} · ${distance}`,
    dueInLabel(listing.timeLimitSeconds),
    order,
  ];
}

/** An accepted contract's decision data: status, trip, feasibility and deadline meter. */
export function activeDecision(
  contract: ActiveContract,
  have: number,
  ready: boolean,
  trip: TripEstimate | null
): ContractDecision {
  const { timeLimitSeconds, remainingSeconds } = contract;
  const timeLeftPercent =
    timeLimitSeconds && remainingSeconds !== null
      ? Math.max(0, Math.min(100, Math.round((remainingSeconds / timeLimitSeconds) * 100)))
      : null;
  return {
    status: activeStatus(contract, have, ready),
    trip,
    feasibility: assessFeasibility(trip, remainingSeconds),
    timeLeftPercent,
  };
}
