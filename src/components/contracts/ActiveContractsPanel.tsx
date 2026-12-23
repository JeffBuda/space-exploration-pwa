import type { ContractFocus } from '@/lib/contractFocus';
import { formatSlotUsage, type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import { ActiveContractCard } from './ActiveContractCard';

export interface ActiveContractsPanelProps {
  items: readonly DeliveryItem[];
  nameOf: SystemNameResolver;
  onComplete?: (contractId: string) => void;
  focus?: ContractFocus;
}

/** "Active Contracts (n / 4)" with one card per accepted contract; empty fits one row. */
export function ActiveContractsPanel({
  items,
  nameOf,
  onComplete,
  focus,
}: ActiveContractsPanelProps) {
  return (
    <section aria-label="Active contracts" className="w-full space-y-2 xl:space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-label font-medium text-secondary-foreground xl:tracking-wide xl:uppercase">
          Active Contracts ({formatSlotUsage(items.length)})
        </h3>
        {items.length === 0 ? <span className="text-xs text-muted-foreground">None</span> : null}
      </div>
      {items.map((item) => (
        <ActiveContractCard
          key={item.contract.id}
          item={item}
          nameOf={nameOf}
          onComplete={onComplete}
          focus={focus}
        />
      ))}
    </section>
  );
}
