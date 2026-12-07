import type { ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import {
  acceptBlockReason,
  contractOrderLabel,
  formatDeadlineLabel,
  type SystemNameResolver,
} from '@/lib/contractView';
import { DeadlineBucketBadge, DistanceTierBadge, KindBadge } from './ContractBadges';

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export interface ContractDetailCardProps {
  listing: ContractListing;
  nameOf: SystemNameResolver;
  credits: number;
  activeCount: number;
  onAccept: (listing: ContractListing) => void;
  onBack: () => void;
}

/** Detail View of one listing: every contract term, Accept, and Back to Listings. */
export function ContractDetailCard(props: ContractDetailCardProps) {
  const { listing, nameOf, credits, activeCount, onAccept, onBack } = props;
  const blockReason = acceptBlockReason(listing, credits, activeCount);
  return (
    <section
      aria-label="Contract detail"
      data-testid="contract-detail"
      className="space-y-2 rounded-lg border border-border bg-muted/30 p-3"
    >
      <h3 className="text-base font-bold">{contractOrderLabel(listing)}</h3>
      <div className="flex flex-wrap items-center gap-1">
        <DistanceTierBadge tier={listing.distanceTier} />
        <DeadlineBucketBadge bucket={listing.deadlineBucket} />
        <KindBadge kind={listing.kind} />
      </div>
      <DetailRow label="Origin">{nameOf(listing.originSystemId)}</DetailRow>
      <DetailRow label="Destination">{nameOf(listing.destinationSystemId)}</DetailRow>
      <DetailRow label="Hops">{listing.hopCount}</DetailRow>
      <DetailRow label="Deadline">{formatDeadlineLabel(listing.timeLimitSeconds)}</DetailRow>
      <DetailRow label="Payout">+{listing.bidCredits} CR</DetailRow>
      <DetailRow label="Upfront deposit">-{listing.depositCredits} CR</DetailRow>
      {blockReason ? <p className="text-xs text-warning">{blockReason}</p> : null}
      <ActionButton
        className="w-full"
        disabled={blockReason !== undefined}
        onClick={() => onAccept(listing)}
      >
        Accept Contract (-{listing.depositCredits} CR)
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onBack}>
        Back to Listings
      </ActionButton>
    </section>
  );
}
