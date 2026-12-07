import { ActionButton } from '@/components/elements/ActionButton';
import {
  contractOrderLabel,
  formatContractTime,
  formatRoute,
  type DeliveryItem,
  type SystemNameResolver,
} from '@/lib/contractView';
import { DeadlineBucketBadge, DistanceTierBadge } from './ContractBadges';

export interface ActiveContractCardProps {
  item: DeliveryItem;
  nameOf: SystemNameResolver;
  onComplete?: (contractId: string) => void;
}

/** An accepted contract: order, route, live countdown, terms, and Complete Delivery. */
export function ActiveContractCard({ item, nameOf, onComplete }: ActiveContractCardProps) {
  const { contract, atDestination, blockReason } = item;
  const payout = contract.bidCredits + contract.depositCredits;
  return (
    <article
      data-testid={`active-contract-${contract.id}`}
      className="space-y-1 rounded-lg border border-border bg-muted/30 p-2 text-sm xl:rounded-md xl:text-[13px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{contractOrderLabel(contract)}</span>
        <span className="font-mono text-xs tabular-nums" data-testid="contract-countdown">
          {formatContractTime(contract.remainingSeconds)}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{formatRoute(contract, nameOf)}</p>
      <div className="flex flex-wrap items-center gap-1">
        <DistanceTierBadge tier={contract.distanceTier} />
        <DeadlineBucketBadge bucket={contract.deadlineBucket} />
        <span className="font-mono text-xs">
          +{contract.bidCredits} CR · Deposit {contract.depositCredits} CR
        </span>
      </div>
      {atDestination && onComplete ? (
        <>
          <ActionButton
            className="w-full"
            disabled={blockReason !== undefined}
            onClick={() => onComplete(contract.id)}
          >
            Complete Delivery (+{payout} CR)
          </ActionButton>
          {blockReason ? <p className="text-xs text-warning">{blockReason}</p> : null}
        </>
      ) : null}
    </article>
  );
}
