import { ActionButton } from '@/components/elements/ActionButton';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import { crPerEnergyLabel, plainTags } from '@/lib/contractDecision';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { ContractCardView } from '@/lib/contractSort';
import {
  acceptBlockReason,
  contractOrderLabel,
  formatHopPath,
  type SystemNameResolver,
} from '@/lib/contractView';
import { ContractStatusChip, ContractTags, FeasibilityText, OnTheWayBadge } from './ContractChips';

export interface ContractCardProps {
  card: ContractCardView;
  nameOf: SystemNameResolver;
  credits: number;
  activeCount: number;
  onAccept: (listing: ContractListing) => void;
}

function CardHeader({ card }: { card: ContractCardView }) {
  const { listing } = card;
  return (
    <div className="flex items-start justify-between gap-2">
      <h4 className="min-w-0 text-sm font-semibold">{contractOrderLabel(listing)}</h4>
      <span className="shrink-0 font-mono text-sm font-bold tabular-nums">
        +{formatCredits(listing.bidCredits)} CR
      </span>
    </div>
  );
}

function CardRoute({ card, nameOf }: Pick<ContractCardProps, 'card' | 'nameOf'>) {
  const { listing, trip } = card;
  const path = trip?.path ?? [listing.originSystemId, listing.destinationSystemId];
  return (
    <p data-testid={`contract-route-${listing.id}`} className="text-xs text-muted-foreground">
      {formatHopPath(path, nameOf)}
    </p>
  );
}

function CardMetrics({ card }: { card: ContractCardView }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="font-mono text-label font-semibold tabular-nums">
        {crPerEnergyLabel(card.crPerEnergy)}
      </span>
      {card.trip ? (
        <span className="font-mono text-label text-muted-foreground tabular-nums">
          {formatWholeNumber(card.trip.energy)} EN
        </span>
      ) : null}
      <FeasibilityText feasibility={card.feasibility} trip={card.trip} />
    </div>
  );
}

function AcceptFooter(props: Omit<ContractCardProps, 'nameOf'>) {
  const { card, credits, activeCount, onAccept } = props;
  const { listing } = card;
  const blockReason = acceptBlockReason(listing, credits, activeCount);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <ContractStatusChip chip={card.status} />
        <ActionButton
          variant="secondary"
          disabled={blockReason !== undefined}
          onClick={() => onAccept(listing)}
        >
          Accept · deposit {formatCredits(listing.depositCredits)} CR
        </ActionButton>
      </div>
      {blockReason ? <p className="text-xs text-warning">{blockReason}</p> : null}
    </div>
  );
}

/** One offered contract that answers "worth it? can I make it? can I afford it?" at a glance. */
export function ContractCard(props: ContractCardProps) {
  const { card, nameOf, ...rest } = props;
  return (
    <article
      data-testid={`contract-listing-${card.listing.id}`}
      className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 xl:space-y-1 xl:p-2.5"
    >
      <CardHeader card={card} />
      <div className="flex flex-wrap items-center gap-1">
        <ContractTags tags={plainTags(card.listing, card.trip)} />
        {card.onTheWay ? <OnTheWayBadge /> : null}
      </div>
      <CardRoute card={card} nameOf={nameOf} />
      <CardMetrics card={card} />
      <AcceptFooter card={card} {...rest} />
    </article>
  );
}
