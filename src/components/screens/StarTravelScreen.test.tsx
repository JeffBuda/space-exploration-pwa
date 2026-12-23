import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { StarTravelScreen, TransitToolbarInfo } from './StarTravelScreen';

const base = {
  toName: 'Kepler',
  energyCost: 5,
  arrivesIn: '2:57',
  arrivalClock: '7:42 PM',
};

describe('StarTravelScreen', () => {
  it('shows the destination, the time left, the arrival clock and the energy cost', () => {
    render(<StarTravelScreen {...base} />);
    expect(screen.getByText('Warp to Kepler')).toBeInTheDocument();
    expect(screen.getByText('Arrives in 2:57')).toBeInTheDocument();
    expect(screen.getByText('Around 7:42 PM')).toBeInTheDocument();
    expect(screen.getByText('5 EN')).toBeInTheDocument();
  });

  it('shows no lane progress, leg count or While you wait list', () => {
    render(<StarTravelScreen {...base} />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText(/leg/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'While you wait' })).not.toBeInTheDocument();
  });

  it('floats the countdown over the bottom of the live map, which stays tappable above it', () => {
    render(<StarTravelScreen {...base} />);
    const overlay = screen.getByTestId('transit-info');
    expect(overlay.className).toContain('pointer-events-none');
    expect(overlay.className).toContain('absolute');
    expect(within(overlay).getByText('Arrives in 2:57')).toBeInTheDocument();
  });

  it('shows the same facts on one toolbar line for desktop', () => {
    render(<TransitToolbarInfo {...base} />);
    const info = screen.getByTestId('transit-info');
    expect(within(info).getByText('Warp to Kepler')).toBeInTheDocument();
    expect(within(info).getByText('Arrives in 2:57')).toBeInTheDocument();
    expect(within(info).getByText('Around 7:42 PM')).toBeInTheDocument();
    expect(within(info).getByText('5 EN')).toBeInTheDocument();
  });
});
