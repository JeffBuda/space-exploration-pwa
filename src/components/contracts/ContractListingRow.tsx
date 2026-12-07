import { ActionButton } from '@/components/elements/ActionButton';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import {
  contractOrderLabel,
  formatContractTime,
  formatHopPath,
  type SystemNameResolver,
} from '@/lib/contractView';
import { DistanceTierBadge, KindBadge } from './ContractBadges';

export interface ContractListingRowProps {
  listing: ContractListing;
  nameOf: SystemNameResolver;
  /** Systems from here to the destination, in order; omitted when no charted route is known. */
  route?: readonly string[];
  onSelect: (listingId: string) => void;
}

/** One tappable Job Board listing (List View). */
export function ContractListingRow({ listing, nameOf, route, onSelect }: ContractListingRowProps) {
  return (
    <ActionButton
      variant="outline"
      data-testid={`contract-listing-${listing.id}`}
      className="h-auto w-full flex-col items-stretch gap-1 px-3 py-2 text-left whitespace-normal"
      onClick={() => onSelect(listing.id)}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold">{contractOrderLabel(listing)}</span>
        <span className="font-mono text-sm font-bold">+{listing.bidCredits} CR</span>
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <DistanceTierBadge tier={listing.distanceTier} />
        <KindBadge kind={listing.kind} />
      </span>
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">
          → {nameOf(listing.destinationSystemId)} · {listing.hopCount}{' '}
          {listing.hopCount === 1 ? 'hop' : 'hops'} · {formatContractTime(listing.timeLimitSeconds)}
        </span>
        <span className="font-mono">Deposit {listing.depositCredits} CR</span>
      </span>
      {route && route.length > 1 ? (
        <span
          data-testid={`contract-route-${listing.id}`}
          className="text-xs leading-snug text-muted-foreground"
        >
          {formatHopPath(route, nameOf)}
        </span>
      ) : null}
    </ActionButton>
  );
}
