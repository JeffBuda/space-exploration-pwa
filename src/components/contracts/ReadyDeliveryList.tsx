import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ActiveContractCard } from './ActiveContractCard';

export interface ReadyDeliveryListProps {
  /** Contracts whose destination is the current system. */
  items: readonly DeliveryItem[];
  nameOf: SystemNameResolver;
  onComplete: (contractId: string) => void;
}

/** "Ready to deliver" cards for the screens the captain docks or idles at (renders nothing when empty). */
export function ReadyDeliveryList({ items, nameOf, onComplete }: ReadyDeliveryListProps) {
  const here = items.filter((item) => item.atDestination);
  if (here.length === 0) return null;
  return (
    <section aria-label="Ready to deliver" className="w-full space-y-2">
      <h3 className="text-xs font-medium text-secondary-foreground">Deliveries Here</h3>
      {here.map((item) => (
        <ActiveContractCard
          key={item.contract.id}
          item={item}
          nameOf={nameOf}
          onComplete={onComplete}
        />
      ))}
    </section>
  );
}
