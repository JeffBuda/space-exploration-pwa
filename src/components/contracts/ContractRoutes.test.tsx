import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ActiveContract, ContractListing } from '@/engine/gameStateMachine.types';
import type { DeliveryItem } from '@/lib/contractView';
import { ActiveContractsPanel } from './ActiveContractsPanel';
import { ContractListingRow } from './ContractListingRow';

const NAMES: Record<string, string> = { sol: 'Sol', a: 'Hertz', b: 'Kepler', c: 'Kelvin' };
const nameOf = (id: string) => NAMES[id] ?? id;

const LISTING: ContractListing = {
  id: 'job-sol-1',
  kind: 'passenger',
  distanceTier: 'local',
  riskTier: 'standard',
  passengerName: 'Ulises Kowalski',
  originSystemId: 'sol',
  destinationSystemId: 'c',
  hopCount: 3,
  timeLimitSeconds: 228,
  bidCredits: 400,
  depositCredits: 160,
};

describe('ContractListingRow', () => {
  it('ends with every hop from the port to the destination', () => {
    render(
      <ContractListingRow
        listing={LISTING}
        nameOf={nameOf}
        route={['sol', 'a', 'b', 'c']}
        onSelect={() => {}}
      />
    );
    const route = screen.getByTestId('contract-route-job-sol-1');
    expect(route).toHaveTextContent('Sol → Hertz → Kepler → Kelvin');
    const button = screen.getByTestId('contract-listing-job-sol-1');
    expect(button.lastElementChild).toBe(route);
  });

  it('omits the route row when no route is known', () => {
    render(<ContractListingRow listing={LISTING} nameOf={nameOf} onSelect={() => {}} />);
    expect(screen.queryByTestId('contract-route-job-sol-1')).not.toBeInTheDocument();
  });
});

describe('ActiveContractsPanel header', () => {
  it('fits the slot count and the empty state on one row', () => {
    render(<ActiveContractsPanel items={[]} nameOf={nameOf} />);
    const heading = screen.getByText('Active Contracts (0 / 4 Slots)');
    expect(heading.parentElement).toContainElement(screen.getByText('None'));
    expect(screen.queryByText('No active contracts')).not.toBeInTheDocument();
  });

  it('shows no empty marker once a contract is held', () => {
    const held: ActiveContract = {
      ...LISTING,
      acceptedAtElapsedSeconds: 0,
      remainingSeconds: 100,
    };
    const items: DeliveryItem[] = [{ contract: held, atDestination: false }];
    render(<ActiveContractsPanel items={items} nameOf={nameOf} />);
    expect(screen.getByText('Active Contracts (1 / 4 Slots)')).toBeInTheDocument();
    expect(screen.queryByText('None')).not.toBeInTheDocument();
  });
});
