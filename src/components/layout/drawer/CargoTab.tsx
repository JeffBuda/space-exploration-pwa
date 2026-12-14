import { useState } from 'react';
import { CargoHoldList } from '@/components/game/CargoHoldList';
import type { CargoSlot } from '@/engine/mapTypes';
import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import { PillGroup } from '@/components/elements/InputControls';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import type { ProbeLaunchView } from '@/lib/probeView';

type CargoSubTab = 'cargo' | 'contracts' | 'probes';

const SUB_TAB_OPTIONS: readonly { value: CargoSubTab; label: string }[] = [
  { value: 'cargo', label: 'Cargo' },
  { value: 'contracts', label: 'Contracts' },
  { value: 'probes', label: 'Probes' },
];

interface CargoTabProps {
  cargoHold?: CargoSlot[];
  /** Active contracts (passengers aboard, element deliveries) with live timers. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  /** Launch Probe control for the Probes sub-tab, when probe launching is available. */
  probeLaunch?: ProbeLaunchView;
}

function CargoHoldPane({ cargoHold }: { cargoHold: readonly CargoSlot[] }) {
  return cargoHold.length === 0 ? (
    <p className="text-sm text-muted-foreground">Hold Empty</p>
  ) : (
    <CargoHoldList cargoHold={[...cargoHold]} />
  );
}

/**
 * CargoTab — Cargo / Contracts / Probes sub-tabs. The Cargo pane is the inventory
 * list of collected elements in the hold (unlimited capacity per design).
 */
export function CargoTab({
  cargoHold = [],
  contracts,
  nameOf = (id) => id,
  probeLaunch,
}: CargoTabProps) {
  const [subTab, setSubTab] = useState<CargoSubTab>('cargo');
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-4 pt-3 xl:px-2 xl:pt-2">
        <PillGroup
          ariaLabel="Cargo panel"
          value={subTab}
          onChange={(v) => {
            if (v === 'cargo' || v === 'contracts' || v === 'probes') setSubTab(v);
          }}
          options={[...SUB_TAB_OPTIONS]}
          className="flex w-full gap-1"
          itemClassName="flex-1"
        />
      </div>
      <div className="scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 xl:p-2">
        {subTab === 'cargo' ? (
          <CargoHoldPane cargoHold={cargoHold} />
        ) : subTab === 'contracts' ? (
          contracts ? (
            <ActiveContractsPanel items={contracts} nameOf={nameOf} />
          ) : (
            <p className="text-sm text-muted-foreground">No active contracts.</p>
          )
        ) : probeLaunch ? (
          <ProbeLaunchPanel {...probeLaunch} />
        ) : (
          <p className="text-sm text-muted-foreground">No probes available.</p>
        )}
      </div>
    </div>
  );
}
