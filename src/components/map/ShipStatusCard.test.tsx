import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ShipStatusView } from '@/lib/shipStatus';
import { ShipStatusCard } from './ShipStatusCard';

const STATUS: ShipStatusView = {
  label: 'Landed · mining',
  tone: 'caution',
  place: 'Aster I · SOL',
  canDo: ['Mine', 'Take off'],
  notFromHere: ['Trade: dock at a Spaceport'],
  chartNote: 'Click any known star to chart a course.',
};

describe('ShipStatusCard', () => {
  it('names the state, the place, what works here and what waits', () => {
    render(<ShipStatusCard {...STATUS} />);
    const card = screen.getByRole('region', { name: 'Ship status' });
    expect(card).toHaveTextContent('Landed · mining');
    expect(card).toHaveTextContent('Aster I · SOL');
    expect(card).toHaveTextContent('Here: Mine · Take off');
    expect(card).toHaveTextContent('Not from here: Trade: dock at a Spaceport');
    expect(card).toHaveTextContent('Click any known star to chart a course.');
  });

  it('leaves out a list with nothing in it', () => {
    render(<ShipStatusCard {...STATUS} canDo={[]} notFromHere={[]} />);
    expect(screen.queryByText(/Here:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Not from here:/)).not.toBeInTheDocument();
  });

  it('collapses to the state and place and expands again', async () => {
    render(<ShipStatusCard {...STATUS} />);
    const toggle = screen.getByRole('button', { name: 'Hide ship status details' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(screen.queryByText(STATUS.chartNote)).not.toBeInTheDocument();
    expect(screen.getByText('Aster I · SOL')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show ship status details' }));
    expect(screen.getByText(STATUS.chartNote)).toBeInTheDocument();
  });

  it('can open collapsed, and then explains the badges on the map once expanded', async () => {
    render(<ShipStatusCard {...STATUS} defaultOpen={false} badgeKinds={['colony', 'bot']} />);
    expect(screen.queryByText(STATUS.chartNote)).not.toBeInTheDocument();
    expect(screen.queryByTestId('map-badge-key')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show ship status details' }));
    expect(screen.getByTestId('map-badge-key')).toHaveTextContent('Mining colony');
    expect(screen.getByTestId('map-badge-key')).toHaveTextContent('Hacked bot');
  });
});
