import { CargoHoldList } from '@/components/game/CargoHoldList';
import type { CargoSlot } from '@/engine/mapTypes';
import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';

interface CargoTabProps {
  cargoHold?: CargoSlot[];
  /** Active contracts (passengers aboard, element deliveries) with live timers. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
}

/**
 * CargoTab — inventory list of collected elements in the hold.
 * Unlimited capacity per design; empty-hold state included.
 */
export function CargoTab({ cargoHold = [], contracts, nameOf = (id) => id }: CargoTabProps) {
  return (
    <div className="space-y-2">
      {contracts ? <ActiveContractsPanel items={contracts} nameOf={nameOf} /> : null}
      <p className="text-xs font-medium text-secondary-foreground">Cargo Hold</p>
      {cargoHold.length === 0 ? (
        <p className="text-sm text-muted-foreground">Hold Empty</p>
      ) : (
        <CargoHoldList cargoHold={cargoHold} />
      )}
    </div>
  );
}
