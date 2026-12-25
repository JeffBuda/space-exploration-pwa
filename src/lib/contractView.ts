/**
 * Display helpers for Job Board contracts: tier labels, order titles, countdown
 * text and the single expiry-alert sentence shared by the Log tab and the
 * in-screen warning notice. Pure — no React, no game logic (the engine decides
 * outcomes; this only words them).
 */
import { formatElapsedDurationDHMS } from '@/engine/offlineProgression';
import { MAX_ACTIVE_CONTRACTS } from '@/engine/constants';
import { getDeliveryBlocker, type DeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type {
  ActiveContract,
  ContractListing,
  ExpiredContractNotice,
  GameState,
} from '@/engine/gameStateMachine.types';
import { formatWholeNumber, formatWholeNumberCeil } from './formatNumber';
import { getElementBySymbol } from '@/lib/game';
import type { TripEstimate } from '@/lib/contractTrip';

/** Resolves a system id to its display name (the shell backs this with the known map). */
export type SystemNameResolver = (systemId: string) => string;

const NO_DEADLINE = 'No deadline';

type OrderFields = Pick<
  ContractListing,
  'kind' | 'passengerName' | 'elementSymbol' | 'elementQuantity'
>;

/** Passenger's full name, or the element order as "5 Fe (Iron)". */
export function contractOrderLabel(contract: OrderFields): string {
  if (contract.kind === 'passenger') return contract.passengerName ?? 'Passenger';
  const symbol = contract.elementSymbol ?? '';
  const name = getElementBySymbol(symbol)?.name;
  const base = `${formatWholeNumber(contract.elementQuantity ?? 0)} ${symbol}`;
  return name ? `${base} (${name})` : base;
}

/** Live countdown text, e.g. `1h 5m 3s` (rounds up so 0.4s reads `1s`); `No deadline` for null. */
export function formatContractTime(seconds: number | null): string {
  if (seconds === null) return NO_DEADLINE;
  return formatElapsedDurationDHMS(Math.ceil(Math.max(0, seconds)));
}

/** Compact window label for a listing: `5m`, `45m`, `8h`, `3d`, or `No deadline`. */
export function formatDeadlineLabel(timeLimitSeconds: number | null): string {
  if (timeLimitSeconds === null || timeLimitSeconds <= 0) return NO_DEADLINE;
  const whole = Math.ceil(timeLimitSeconds);
  if (whole % 86400 === 0) return `${whole / 86400}d`;
  if (whole % 3600 === 0) return `${whole / 3600}h`;
  if (whole % 60 === 0) return `${whole / 60}m`;
  return formatContractTime(whole);
}

export function formatSlotUsage(activeCount: number): string {
  return `${formatWholeNumber(activeCount)} / ${formatWholeNumber(MAX_ACTIVE_CONTRACTS)}`;
}

export function formatRoute(
  contract: Pick<ContractListing, 'originSystemId' | 'destinationSystemId'>,
  nameOf: SystemNameResolver
): string {
  return `${nameOf(contract.originSystemId)} → ${nameOf(contract.destinationSystemId)}`;
}

/** Every system a route passes through, e.g. "Sol → Kepler → Kelvin". */
export function formatHopPath(path: readonly string[], nameOf: SystemNameResolver): string {
  return path.map(nameOf).join(' → ');
}

const BLOCKER_REASONS: Readonly<Record<DeliveryBlocker, string>> = {
  wrong_phase: 'Not available on this screen',
  wrong_location: 'Deliver at the destination system',
  expired: 'Contract expired',
  missing_cargo: 'Not enough units in cargo',
};

export function deliveryBlockerReason(blocker: DeliveryBlocker): string {
  return BLOCKER_REASONS[blocker];
}

/** Tooltip/disabled reason for an Accept button, or undefined when it can be pressed. */
export function acceptBlockReason(
  contract: Pick<ContractListing, 'depositCredits'>,
  credits: number,
  activeCount: number
): string | undefined {
  if (activeCount >= MAX_ACTIVE_CONTRACTS) {
    return `All ${MAX_ACTIVE_CONTRACTS} contract slots are in use`;
  }
  if (credits < contract.depositCredits) {
    return `Need ${formatWholeNumberCeil(contract.depositCredits - credits)} more CR for the deposit`;
  }
  return undefined;
}

/** Pill text on every contract-expiry notice (the sentence itself no longer repeats it). */
export const CONTRACT_EXPIRED_LABEL = 'Contract Expired';

/** The expiry alert sentence (title, route, forfeited deposit, contract value, slot usage). */
export function formatExpiredContractMessage(
  notice: ExpiredContractNotice,
  nameOf: SystemNameResolver,
  activeCount: number
): string {
  const route = formatRoute(notice, nameOf);
  return (
    `${notice.title} (${route}). ` +
    `Deposit forfeited: -${formatWholeNumber(notice.depositCredits)} CR. ` +
    `Contract value: ${formatWholeNumber(notice.bidCredits)} CR. ` +
    `${formatWholeNumber(activeCount)}/${formatWholeNumber(MAX_ACTIVE_CONTRACTS)} active.`
  );
}

export type ChipTone = 'neutral' | 'success' | 'caution' | 'danger';

/** A one-glance state of a contract, e.g. "In hold ✓" or "Need 2 · buy here". */
export interface StatusChip {
  readonly label: string;
  readonly tone: ChipTone;
}

/** Whether the known trip fits inside the deadline. */
export type Feasibility =
  | { readonly kind: 'ok'; readonly spareSeconds: number | null }
  | { readonly kind: 'late'; readonly shortSeconds: number }
  | { readonly kind: 'unknown' };

/** What a player needs to decide about an accepted contract without opening anything. */
export interface ContractDecision {
  readonly status: StatusChip;
  readonly trip: TripEstimate | null;
  readonly feasibility: Feasibility;
  /** Share of the deadline still left (0-100); null when the contract has no deadline. */
  readonly timeLeftPercent: number | null;
}

/** One active contract plus whether (and why not) it can be turned in right now. */
export interface DeliveryItem {
  readonly contract: ActiveContract;
  /** True when the ship is at the contract's destination system. */
  readonly atDestination: boolean;
  /** Why Complete Delivery is disabled; undefined when it can be pressed. */
  readonly blockReason?: string;
  /** Present on the Job Board tray, where each card has to answer "can I make it?". */
  readonly decision?: ContractDecision;
}

/** Delivery status of every active contract, derived from the engine's own blocker rule. */
export function buildDeliveryItems(state: GameState): readonly DeliveryItem[] {
  return state.activeContracts.map((contract) => {
    const blocker = getDeliveryBlocker(state, contract);
    return {
      contract,
      atDestination: contract.destinationSystemId === state.currentLocationId,
      blockReason: blocker ? deliveryBlockerReason(blocker) : undefined,
    };
  });
}

/** Items that can be completed this instant. */
export function readyDeliveries(items: readonly DeliveryItem[]): readonly DeliveryItem[] {
  return items.filter((item) => item.atDestination && item.blockReason === undefined);
}

/** What a completed contract pays: the bid plus the returned deposit. */
export function contractPayout(contract: Pick<ActiveContract, 'bidCredits' | 'depositCredits'>) {
  return contract.bidCredits + contract.depositCredits;
}

/** The deliveries due where the ship is, as one call to action. */
export interface DueDeliveries {
  readonly count: number;
  /** Everything the due contracts pay together. */
  readonly payoutCredits: number;
  /** Completes every due contract through the engine's own complete-contract action. */
  readonly onDeliver: () => void;
}

/** The one delivery cue for `items`, or undefined when nothing can be handed in right now. */
export function buildDueDeliveries(
  items: readonly DeliveryItem[],
  onComplete: (contractId: string) => void
): DueDeliveries | undefined {
  const due = readyDeliveries(items);
  if (due.length === 0) return undefined;
  return {
    count: due.length,
    payoutCredits: due.reduce((sum, { contract }) => sum + contractPayout(contract), 0),
    onDeliver: () => {
      due.forEach(({ contract }) => {
        onComplete(contract.id);
      });
    },
  };
}
