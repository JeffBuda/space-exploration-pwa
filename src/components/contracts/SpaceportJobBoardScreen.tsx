import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { PillGroup } from '@/components/elements/InputControls';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import {
  CONTRACT_SORT_OPTIONS,
  filterContractCards,
  parseContractSort,
  sortContractCards,
  type ContractCardView,
  type ContractSortKey,
} from '@/lib/contractSort';
import type { ContractFocus } from '@/lib/contractFocus';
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
  /** Shows a contract's shortest route on the star map beside the board. */
  focus?: ContractFocus;
  /** Sort/filter pill selected on first render (stories and tests land on a filtered board). */
  initialSort?: ContractSortKey;
}

interface ListingsViewProps extends Pick<SpaceportJobBoardScreenProps, 'nameOf' | 'credits'> {
  cards: readonly ContractCardView[];
  activeCount: number;
  onAccept: SpaceportJobBoardScreenProps['onAccept'];
  focus?: ContractFocus;
  initialSort?: ContractSortKey;
}

function ListingsView({ cards, activeCount, initialSort = 'cr_en', ...rest }: ListingsViewProps) {
  const [sort, setSort] = useState<ContractSortKey>(initialSort);
  const visible = sortContractCards(filterContractCards(cards, sort), sort);
  const onTheWay = sort === 'on_the_way';
  return (
    <section aria-label="Available contracts" className="space-y-2 xl:space-y-1.5">
      <h3 className="text-label font-medium text-secondary-foreground xl:tracking-wide xl:uppercase">
        Available Contracts
      </h3>
      <PillGroup
        ariaLabel="Sort and filter contracts"
        value={sort}
        onChange={(value) => setSort(parseContractSort(value))}
        options={[...CONTRACT_SORT_OPTIONS]}
      />
      {onTheWay && cards.length > 0 ? (
        <p className="text-label text-muted-foreground">
          {visible.length === 0
            ? 'No contracts to a stop on your plotted route or saved course yet.'
            : `${visible.length} of ${cards.length} contracts on your plotted route or saved course`}
        </p>
      ) : null}
      {cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">No contracts on offer right now</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Plot a route on the star map (or save a course), then ★ On the way will list only the
          contracts you can deliver on that trip — or pick Best CR/EN to see every offer.
        </p>
      ) : (
        visible.map((card) => (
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
  const { focus, initialSort } = props;
  return (
    <div className="flex flex-col gap-4 p-4 xl:gap-2.5 xl:p-3">
      <h2 className="text-lg font-bold xl:text-base">{systemName} Job Board</h2>
      <ActiveContractsPanel
        items={deliveries}
        nameOf={nameOf}
        onComplete={onComplete}
        focus={focus}
      />
      <ListingsView
        cards={cards}
        activeCount={deliveries.length}
        nameOf={nameOf}
        credits={credits}
        onAccept={onAccept}
        focus={focus}
        initialSort={initialSort}
      />
    </div>
  );
}

/** Action dock: Back to Spaceport. */
export function SpaceportJobBoardActionDock({ onLeave }: { onLeave: () => void }) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="default" className="w-full" onClick={onLeave}>
          Back to Spaceport
        </ActionButton>
      </DockBack>
    </ActionDockGrid>
  );
}
