import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import {
  contractOrderLabel,
  formatContractTime,
  formatRoute,
  type ContractDecision,
  type DeliveryItem,
  type SystemNameResolver,
} from '@/lib/contractView';
import { formatCredits } from '@/lib/game';
import { ContractStatusChip, FeasibilityText } from './ContractChips';

export interface ActiveContractCardProps {
  item: DeliveryItem;
  nameOf: SystemNameResolver;
  onComplete?: (contractId: string) => void;
}

function DecisionRow({ decision }: { decision: ContractDecision }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ContractStatusChip chip={decision.status} />
        <FeasibilityText feasibility={decision.feasibility} trip={decision.trip} />
      </div>
      {decision.timeLeftPercent !== null ? (
        <ProgressMeter value={decision.timeLeftPercent} ariaLabel="Time left" />
      ) : null}
    </div>
  );
}

/** An accepted contract: order, route, live countdown, terms, status and Complete Delivery. */
export function ActiveContractCard({ item, nameOf, onComplete }: ActiveContractCardProps) {
  const { contract, atDestination, blockReason, decision } = item;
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
      <p className="font-mono text-xs">
        +{formatCredits(contract.bidCredits)} CR · Deposit {formatCredits(contract.depositCredits)}{' '}
        CR
      </p>
      {decision ? <DecisionRow decision={decision} /> : null}
      {atDestination && onComplete ? (
        <>
          <ActionButton
            variant="secondary"
            className="w-full"
            disabled={blockReason !== undefined}
            onClick={() => onComplete(contract.id)}
          >
            Complete Delivery (+{formatCredits(payout)} CR)
          </ActionButton>
          {blockReason ? <p className="text-xs text-warning">{blockReason}</p> : null}
        </>
      ) : null}
    </article>
  );
}
