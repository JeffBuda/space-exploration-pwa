import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { ContractCardView } from '@/lib/contractSort';
import type { ContractDecision, DeliveryItem } from '@/lib/contractView';
import { ActiveContractsPanel } from './ActiveContractsPanel';
import { ContractCard } from './ContractCard';

const NAMES: Record<string, string> = { sol: 'Sol', a: 'Hertz', b: 'Kepler', c: 'Kelvin' };
const nameOf = (id: string) => NAMES[id] ?? id;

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
  trip: { path: ['sol', 'a', 'b', 'c'], energy: 16, seconds: 240, lightYears: 8.1 },
  crPerEnergy: 25,
  feasibility: { kind: 'ok', spareSeconds: 960 },
  status: { label: 'Need 2 · buy here', tone: 'caution' },
  onTheWay: false,
};

function renderCard(card: ContractCardView, credits = 500, activeCount = 0) {
  const onAccept = vi.fn();
  render(
    <ContractCard
      card={card}
      nameOf={nameOf}
      credits={credits}
      activeCount={activeCount}
      onAccept={onAccept}
    />
  );
  return onAccept;
}

describe('ContractCard', () => {
  it('shows reward, CR/EN, trip, status, plain tags and every hop', () => {
    renderCard(CARD);
    expect(screen.getByText('+400 CR')).toBeInTheDocument();
    expect(screen.getByText('25 CR/EN')).toBeInTheDocument();
    expect(screen.getByText('16 EN')).toBeInTheDocument();
    expect(screen.getByText('4m trip · 16m spare')).toBeInTheDocument();
    expect(screen.getByText('Need 2 · buy here')).toBeInTheDocument();
    expect(screen.getByText('Short hop · 8.1 LY')).toBeInTheDocument();
    expect(screen.getByText('Due in 20 min')).toBeInTheDocument();
    expect(screen.getByText('Deliver 2 K')).toBeInTheDocument();
    expect(screen.getByTestId('contract-route-job-sol-1')).toHaveTextContent(
      'Sol → Hertz → Kepler → Kelvin'
    );
  });

  it('badges a contract whose destination is on the plotted route or saved course', () => {
    renderCard({ ...CARD, onTheWay: true });
    expect(screen.getByText('★ On the way')).toBeInTheDocument();
  });

  it('accepts through the deposit-labelled button', async () => {
    const onAccept = renderCard(CARD);
    await userEvent.click(screen.getByRole('button', { name: 'Accept · deposit 40 CR' }));
    expect(onAccept).toHaveBeenCalledWith(LISTING);
  });

  it('shows a dash for CR/EN and no energy when the trip is unknown', () => {
    renderCard({
      ...CARD,
      trip: null,
      crPerEnergy: null,
      feasibility: { kind: 'unknown' },
    });
    expect(screen.getByText('— CR/EN')).toBeInTheDocument();
    expect(screen.getByText('Route not charted yet')).toBeInTheDocument();
    expect(screen.queryByText(/ EN$/)).not.toBeInTheDocument();
    expect(screen.getByTestId('contract-route-job-sol-1')).toHaveTextContent('Sol → Kelvin');
  });

  it('gates Accept with the reason at full slots or short on credits', () => {
    renderCard(CARD, 500, 4);
    expect(screen.getByRole('button', { name: /^Accept/ })).toBeDisabled();
    expect(screen.getByText('All 4 contract slots are in use')).toBeInTheDocument();
  });
});

const HELD = { ...LISTING, acceptedAtElapsedSeconds: 0, remainingSeconds: 600 };

function item(decision: ContractDecision | undefined): DeliveryItem {
  return { contract: HELD, atDestination: false, decision };
}

describe('ActiveContractsPanel', () => {
  it('fits the slot count and the empty state on one row', () => {
    render(<ActiveContractsPanel items={[]} nameOf={nameOf} />);
    const heading = screen.getByText('Active Contracts (0 / 4)');
    expect(heading.parentElement).toContainElement(screen.getByText('None'));
  });

  it('shows status, feasibility and a time-left meter on a decision card', () => {
    render(
      <ActiveContractsPanel
        nameOf={nameOf}
        items={[
          item({
            status: { label: 'In hold ✓', tone: 'success' },
            trip: CARD.trip,
            feasibility: { kind: 'late', shortSeconds: 60 },
            timeLeftPercent: 50,
          }),
        ]}
      />
    );
    expect(screen.getByText('Active Contracts (1 / 4)')).toBeInTheDocument();
    expect(screen.getByText('In hold ✓')).toBeInTheDocument();
    expect(screen.getByText('4m trip · 1m too slow')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Time left' })).toBeInTheDocument();
  });

  it('omits the decision row and meter without decision data or a deadline', () => {
    render(<ActiveContractsPanel items={[item(undefined)]} nameOf={nameOf} />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    render(
      <ActiveContractsPanel
        nameOf={nameOf}
        items={[
          item({
            status: { label: 'On board', tone: 'neutral' },
            trip: null,
            feasibility: { kind: 'unknown' },
            timeLeftPercent: null,
          }),
        ]}
      />
    );
    expect(screen.getByText('On board')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
