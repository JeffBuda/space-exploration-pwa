import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { ContractCardView } from '@/lib/contractSort';
import { SpaceportJobBoardScreen } from './SpaceportJobBoardScreen';

const NAMES: Record<string, string> = { sol: 'Sol', a: 'Hertz', b: 'Kepler', c: 'Kelvin' };
const nameOf = (id: string) => NAMES[id] ?? id;

function card(
  id: string,
  destinationSystemId: string,
  crPerEnergy: number,
  onTheWay: boolean
): ContractCardView {
  const listing: ContractListing = {
    id,
    kind: 'passenger',
    distanceTier: 'local',
    deadlineBucket: 'session',
    originSystemId: 'sol',
    destinationSystemId,
    hopCount: 1,
    timeLimitSeconds: 3600,
    bidCredits: 100,
    depositCredits: 10,
    passengerName: `Passenger ${id}`,
  };
  return {
    listing,
    trip: { path: ['sol', destinationSystemId], energy: 4, seconds: 240, lightYears: 2 },
    crPerEnergy,
    feasibility: { kind: 'ok', spareSeconds: 3360 },
    status: { label: 'Passenger · no cargo', tone: 'neutral' },
    onTheWay,
  };
}

// The off-route card has the best CR/EN on the board, so only a real filter can hide it.
const ON_ROUTE_LOW = card('on-low', 'a', 1, true);
const OFF_ROUTE_BEST = card('off-best', 'b', 99, false);
const ON_ROUTE_HIGH = card('on-high', 'c', 5, true);
const OFF_ROUTE_LOW = card('off-low', 'nowhere', 2, false);
const ALL = [ON_ROUTE_LOW, OFF_ROUTE_BEST, ON_ROUTE_HIGH, OFF_ROUTE_LOW];

function renderBoard(cards: readonly ContractCardView[], initialSort?: 'on_the_way') {
  render(
    <SpaceportJobBoardScreen
      systemName="Sol"
      credits={500}
      cards={cards}
      deliveries={[]}
      nameOf={nameOf}
      onAccept={vi.fn()}
      onComplete={vi.fn()}
      initialSort={initialSort}
    />
  );
}

const visibleIds = () =>
  screen
    .getAllByTestId(/^contract-listing-/)
    .map((el) => el.getAttribute('data-testid')?.replace('contract-listing-', ''));

describe('SpaceportJobBoardScreen ★ On the way filter', () => {
  it('shows every contract by default, then filters to route stops and back', async () => {
    renderBoard(ALL);
    expect(visibleIds()).toHaveLength(4);

    await userEvent.click(screen.getByRole('radio', { name: '★ On the way' }));

    expect(visibleIds()).toEqual(['on-high', 'on-low']);
    for (const id of ['on-high', 'on-low']) {
      expect(
        within(screen.getByTestId(`contract-listing-${id}`)).getByText('★ On the way')
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText('2 of 4 contracts on your plotted route or saved course')
    ).toBeInTheDocument();
    expect(screen.queryByText('Passenger off-best')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Best CR/EN' }));
    expect(visibleIds()).toHaveLength(4);
    expect(screen.queryByText(/contracts on your plotted route/)).not.toBeInTheDocument();
  });

  it('explains the empty filter when no destination is on the route', () => {
    renderBoard([OFF_ROUTE_BEST, OFF_ROUTE_LOW], 'on_the_way');
    expect(screen.queryAllByTestId(/^contract-listing-/)).toHaveLength(0);
    expect(
      screen.getByText('No contracts to a stop on your plotted route or saved course yet.')
    ).toBeInTheDocument();
    expect(screen.getByText(/Plot a route on the star map/)).toBeInTheDocument();
  });

  it('keeps the plain empty-board message when nothing is on offer at all', () => {
    renderBoard([], 'on_the_way');
    expect(screen.getByText('No contracts on offer right now')).toBeInTheDocument();
    expect(screen.queryByText(/Plot a route on the star map/)).not.toBeInTheDocument();
  });
});
