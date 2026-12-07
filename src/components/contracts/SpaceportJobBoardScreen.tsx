import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ActiveContractsPanel } from './ActiveContractsPanel';
import { ContractDetailCard } from './ContractDetailCard';
import { ContractListingRow } from './ContractListingRow';

export interface SpaceportJobBoardScreenProps {
  systemName: string;
  credits: number;
  /** From the engine's fog-of-war filter (`getAvailableContractsForPort`). */
  listings: readonly ContractListing[];
  /** Every active contract with its delivery status. */
  deliveries: readonly DeliveryItem[];
  nameOf: SystemNameResolver;
  /** Charted hop-by-hop route per listing id (engine `getContractRoutes`). */
  routes?: Readonly<Record<string, readonly string[]>>;
  onAccept: (listing: ContractListing) => void;
  onComplete: (contractId: string) => void;
}

function ListingsView(props: {
  listings: readonly ContractListing[];
  nameOf: SystemNameResolver;
  routes?: Readonly<Record<string, readonly string[]>>;
  onSelect: (id: string) => void;
}) {
  const { listings, nameOf, routes, onSelect } = props;
  return (
    <section aria-label="Available contracts" className="space-y-2 xl:space-y-1.5">
      <h3 className="text-xs font-medium text-secondary-foreground xl:text-[11px] xl:tracking-wide xl:uppercase">
        Available Contracts
      </h3>
      {listings.length === 0 ? (
        <p className="text-sm text-muted-foreground">No contracts on offer right now</p>
      ) : (
        listings.map((listing) => (
          <ContractListingRow
            key={listing.id}
            listing={listing}
            nameOf={nameOf}
            route={routes?.[listing.id]}
            onSelect={onSelect}
          />
        ))
      )}
      <p className="text-xs text-muted-foreground xl:text-[11px]">
        Explore and scan more star systems to unlock Mid-Range &amp; Epic contracts
      </p>
    </section>
  );
}

/**
 * SpaceportJobBoardScreen — Active Contracts on top, then either the fog-of-war
 * filtered listings (List View) or one listing's terms (Detail View). Which view
 * is showing is local UI state; the engine only knows the phase.
 */
export function SpaceportJobBoardScreen(props: SpaceportJobBoardScreenProps) {
  const { systemName, credits, listings, deliveries, nameOf, routes, onAccept, onComplete } = props;
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const selected = listings.find((listing) => listing.id === selectedListingId);

  return (
    <div className="flex flex-col gap-4 p-4 xl:gap-2.5 xl:p-3">
      <h2 className="text-lg font-bold xl:text-base">{systemName} Job Board</h2>
      <ActiveContractsPanel items={deliveries} nameOf={nameOf} onComplete={onComplete} />
      {selected ? (
        <ContractDetailCard
          listing={selected}
          nameOf={nameOf}
          credits={credits}
          activeCount={deliveries.length}
          onAccept={(listing) => {
            onAccept(listing);
            setSelectedListingId(null);
          }}
          onBack={() => setSelectedListingId(null)}
        />
      ) : (
        <ListingsView
          listings={listings}
          nameOf={nameOf}
          routes={routes}
          onSelect={setSelectedListingId}
        />
      )}
    </div>
  );
}

/** Action dock: Leave Job Board. */
export function SpaceportJobBoardActionDock({ onLeave }: { onLeave: () => void }) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="secondary" className="w-full" onClick={onLeave}>
          Leave Job Board
        </ActionButton>
      </DockBack>
    </ActionDockGrid>
  );
}
