import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { TripEstimate } from '@/lib/contractTrip';
import type { Feasibility, StatusChip } from '@/lib/contractView';

/** One offered contract with everything its card shows, so no tap is needed to decide. */
export interface ContractCardView {
  readonly listing: ContractListing;
  readonly trip: TripEstimate | null;
  readonly crPerEnergy: number | null;
  readonly feasibility: Feasibility;
  readonly status: StatusChip;
  /** True when the destination is already a stop on the plotted route. */
  readonly onTheWay: boolean;
}

export type ContractSortKey = 'cr_en' | 'soonest' | 'on_the_way';

export const CONTRACT_SORT_OPTIONS: readonly { value: ContractSortKey; label: string }[] = [
  { value: 'cr_en', label: 'Best CR/EN' },
  { value: 'soonest', label: 'Soonest' },
  { value: 'on_the_way', label: '★ On the way' },
];

/** The pill value as a sort key; an empty value (pill toggled off) falls back to Best CR/EN. */
export function parseContractSort(value: string): ContractSortKey {
  return CONTRACT_SORT_OPTIONS.find((option) => option.value === value)?.value ?? 'cr_en';
}

function byId(a: ContractCardView, b: ContractCardView): number {
  return a.listing.id < b.listing.id ? -1 : 1;
}

function byCrPerEnergy(a: ContractCardView, b: ContractCardView): number {
  const left = a.crPerEnergy ?? -1;
  const right = b.crPerEnergy ?? -1;
  return right - left || b.listing.bidCredits - a.listing.bidCredits || byId(a, b);
}

function byDeadline(a: ContractCardView, b: ContractCardView): number {
  const left = a.listing.timeLimitSeconds ?? Infinity;
  const right = b.listing.timeLimitSeconds ?? Infinity;
  if (left === right) return byCrPerEnergy(a, b);
  return left < right ? -1 : 1;
}

function byOnTheWay(a: ContractCardView, b: ContractCardView): number {
  return Number(b.onTheWay) - Number(a.onTheWay) || byCrPerEnergy(a, b);
}

const COMPARATORS: Readonly<
  Record<ContractSortKey, (a: ContractCardView, b: ContractCardView) => number>
> = { cr_en: byCrPerEnergy, soonest: byDeadline, on_the_way: byOnTheWay };

export function sortContractCards(
  cards: readonly ContractCardView[],
  key: ContractSortKey
): readonly ContractCardView[] {
  return [...cards].sort(COMPARATORS[key]);
}
