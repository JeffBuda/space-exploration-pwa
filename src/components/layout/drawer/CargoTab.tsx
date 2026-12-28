import { CargoHoldList } from '@/components/game/CargoHoldList';
import type { CargoSlot } from '@/engine/mapTypes';
import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import type { ContractFocus } from '@/lib/contractFocus';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';

interface CargoTabProps {
  cargoHold?: CargoSlot[];
  /** Active contracts (passengers aboard, element deliveries) with live timers. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  /** Picking a contract shows its shortest route on the star map. */
  focus?: ContractFocus;
  /** One line on the probes aboard and in flight; launching lives in Comms ▸ Probes. */
  probeSummary?: string;
}

/**
 * CargoTab — inventory list of collected elements in the hold, then a line on the probes aboard.
 * Unlimited capacity per design; empty-hold state included.
 */
export function CargoTab({
  cargoHold = [],
  contracts,
  nameOf = (id) => id,
  focus,
  probeSummary,
}: CargoTabProps) {
  return (
    <div className="space-y-2">
      {contracts ? <ActiveContractsPanel items={contracts} nameOf={nameOf} focus={focus} /> : null}
      <p className="text-xs font-medium text-secondary-foreground">Cargo Hold</p>
      {cargoHold.length === 0 ? (
        <p className="text-sm text-muted-foreground">Hold Empty</p>
      ) : (
        <CargoHoldList cargoHold={cargoHold} />
      )}
      {probeSummary ? (
        <p data-testid="hold-probe-summary" className="text-label text-muted-foreground">
          {probeSummary}
        </p>
      ) : null}
    </div>
  );
}
