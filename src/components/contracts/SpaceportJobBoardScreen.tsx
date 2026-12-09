import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { PillGroup } from '@/components/elements/InputControls';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import {
  CONTRACT_SORT_OPTIONS,
  parseContractSort,
  sortContractCards,
  type ContractCardView,
  type ContractSortKey,
} from '@/lib/contractSort';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ActiveContractsPanel } from './ActiveContractsPanel';
import { ContractCard } from './ContractCard';

export interface SpaceportJobBoardScreenProps {
  systemName: string;
  credits: number;
  /** Fog-of-war filtered listings with their trip, CR/EN, feasibility and hold status. */
  cards: readonly ContractCardView[];
  /** Every accepted contract, with its decision data. */
  deliveries: readonly DeliveryItem[];
  nameOf: SystemNameResolver;
  onAccept: (listing: ContractListing) => void;
  onComplete: (contractId: string) => void;
}

interface ListingsViewProps extends Pick<SpaceportJobBoardScreenProps, 'nameOf' | 'credits'> {
  cards: readonly ContractCardView[];
  activeCount: number;
  onAccept: SpaceportJobBoardScreenProps['onAccept'];
}

function ListingsView({ cards, activeCount, ...rest }: ListingsViewProps) {
  const [sort, setSort] = useState<ContractSortKey>('cr_en');
  return (
    <section aria-label="Available contracts" className="space-y-2 xl:space-y-1.5">
      <h3 className="text-label font-medium text-secondary-foreground xl:tracking-wide xl:uppercase">
        Available Contracts
      </h3>
      <PillGroup
        ariaLabel="Sort contracts"
        value={sort}
        onChange={(value) => setSort(parseContractSort(value))}
        options={[...CONTRACT_SORT_OPTIONS]}
      />
      {cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">No contracts on offer right now</p>
      ) : (
        sortContractCards(cards, sort).map((card) => (
          <ContractCard key={card.listing.id} card={card} activeCount={activeCount} {...rest} />
        ))
      )}
      <p className="text-label text-muted-foreground">
        Explore and scan more star systems to unlock longer trips and bigger payouts
      </p>
    </section>
  );
}

/** Job Board: the accepted-contract tray on top, then every offer as a decision card. */
export function SpaceportJobBoardScreen(props: SpaceportJobBoardScreenProps) {
  const { systemName, credits, cards, deliveries, nameOf, onAccept, onComplete } = props;
  return (
    <div className="flex flex-col gap-4 p-4 xl:gap-2.5 xl:p-3">
      <h2 className="text-lg font-bold xl:text-base">{systemName} Job Board</h2>
      <ActiveContractsPanel items={deliveries} nameOf={nameOf} onComplete={onComplete} />
      <ListingsView
        cards={cards}
        activeCount={deliveries.length}
        nameOf={nameOf}
        credits={credits}
        onAccept={onAccept}
      />
    </div>
  );
}

/** Action dock: Back to Spaceport. */
export function SpaceportJobBoardActionDock({ onLeave }: { onLeave: () => void }) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="secondary" className="w-full" onClick={onLeave}>
          Back to Spaceport
        </ActionButton>
      </DockBack>
    </ActionDockGrid>
  );
}
