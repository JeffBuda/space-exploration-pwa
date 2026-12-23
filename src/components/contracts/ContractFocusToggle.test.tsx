import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { ContractCardView } from '@/lib/contractSort';
import type { DeliveryItem } from '@/lib/contractView';
import type { ContractFocus } from '@/lib/contractFocus';
import { ActiveContractsPanel } from './ActiveContractsPanel';
import { ContractCard } from './ContractCard';
import { ContractFocusToggle } from './ContractFocusToggle';

const nameOf = (id: string) => ({ sol: 'Sol', c: 'Kelvin' })[id] ?? id;

const LISTING: ContractListing = {
  id: 'job-sol-1',
  kind: 'element_supply',
  distanceTier: 'local',
  deadlineBucket: 'session',
  elementSymbol: 'K',
  elementQuantity: 2,
  originSystemId: 'sol',
  destinationSystemId: 'c',
  hopCount: 3,
  timeLimitSeconds: 1200,
  bidCredits: 400,
  depositCredits: 40,
};

const CARD: ContractCardView = {
  listing: LISTING,
  trip: null,
  crPerEnergy: null,
  feasibility: { kind: 'unknown' },
  status: { label: 'Need 2 · buy here', tone: 'caution' },
  onTheWay: false,
};

const ACTIVE: DeliveryItem = {
  contract: { ...LISTING, acceptedAtElapsedSeconds: 0, remainingSeconds: 600 },
  atDestination: false,
};

const focusOn = (destinationId: string | null): ContractFocus & { onToggle: () => void } => ({
  destinationId,
  onToggle: vi.fn(),
});

describe('ContractFocusToggle', () => {
  it('says what it will do and reports its pressed state', () => {
    const { rerender } = render(
      <ContractFocusToggle destinationName="Kelvin" focused={false} onToggle={() => undefined} />
    );
    const show = screen.getByRole('button', { name: 'Show route to Kelvin on the map' });
    expect(show).toHaveAttribute('aria-pressed', 'false');
    rerender(<ContractFocusToggle destinationName="Kelvin" focused onToggle={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Hide route to Kelvin on the map' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});

describe('contract cards with a map focus', () => {
  it('an offered contract toggles the route to its destination and marks the picked card', async () => {
    const focus = focusOn(null);
    const { rerender } = render(
      <ContractCard
        card={CARD}
        nameOf={nameOf}
        credits={500}
        activeCount={0}
        onAccept={vi.fn()}
        focus={focus}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Show route to Kelvin/ }));
    expect(focus.onToggle).toHaveBeenCalledWith('c');
    expect(screen.getByTestId('contract-listing-job-sol-1')).not.toHaveClass('border-accent');
    rerender(
      <ContractCard
        card={CARD}
        nameOf={nameOf}
        credits={500}
        activeCount={0}
        onAccept={vi.fn()}
        focus={focusOn('c')}
      />
    );
    expect(screen.getByTestId('contract-listing-job-sol-1')).toHaveClass('border-accent');
  });

  it('an accepted contract in the tray or Cargo tab does the same', async () => {
    const focus = focusOn('c');
    render(<ActiveContractsPanel items={[ACTIVE]} nameOf={nameOf} focus={focus} />);
    expect(screen.getByTestId('active-contract-job-sol-1')).toHaveClass('border-accent');
    await userEvent.click(screen.getByRole('button', { name: /Hide route to Kelvin/ }));
    expect(focus.onToggle).toHaveBeenCalledWith('c');
  });

  it('offers no route button where the screen has no map to show it on', () => {
    render(<ActiveContractsPanel items={[ACTIVE]} nameOf={nameOf} />);
    expect(screen.queryByRole('button', { name: /route to/ })).not.toBeInTheDocument();
  });
});
