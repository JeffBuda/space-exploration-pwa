import { CargoHoldList } from '@/components/game/CargoHoldList';
import type { CargoSlot } from '@/engine/mapTypes';
import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ContractFocus } from '@/lib/contractFocus';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import type { ProbeLaunchView } from '@/lib/probeView';

interface CargoTabProps {
  cargoHold?: CargoSlot[];
  /** Active contracts (passengers aboard, element deliveries) with live timers. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  /** Picking a contract shows its shortest route on the star map. */
  focus?: ContractFocus;
  /** The probes the ship carries and how to launch one; the Probes section shows only with it. */
  probeLaunch?: ProbeLaunchView;
}

/** The probes in the hold: how many of each tier, how many are flying, and the launch control. */
function ProbesSection({ probeLaunch }: { probeLaunch: ProbeLaunchView }) {
  return (
    <section aria-label="Probes" className="space-y-1">
      <p className="text-xs font-medium text-secondary-foreground">Probes</p>
      <ProbeLaunchPanel {...probeLaunch} />
    </section>
  );
}

/**
 * CargoTab — inventory list of collected elements in the hold, then the probes the ship carries.
 * Unlimited capacity per design; empty-hold state included.
 */
export function CargoTab({
  cargoHold = [],
  contracts,
  nameOf = (id) => id,
  focus,
  probeLaunch,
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
      {probeLaunch ? <ProbesSection probeLaunch={probeLaunch} /> : null}
    </div>
  );
}
