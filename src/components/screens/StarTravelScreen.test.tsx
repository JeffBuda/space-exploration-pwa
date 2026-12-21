import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { StarTravelScreen } from './StarTravelScreen';

const base = {
  fromName: 'Sol',
  toName: 'Kepler',
  energyCost: 5,
  legsRemaining: 0,
  arrivesIn: '2:57',
  arrivalClock: '7:42 PM',
  progress: 40,
  waitCards: [],
};

describe('StarTravelScreen', () => {
  it('shows the time left, the arrival clock and the lane', () => {
    render(<StarTravelScreen {...base} />);
    expect(screen.getByText('Arrives in 2:57')).toBeInTheDocument();
    expect(screen.getByText('Around 7:42 PM')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Warp progress' })).toBeInTheDocument();
    expect(screen.getByText('Final leg')).toBeInTheDocument();
  });

  it('counts the legs still to fly', () => {
    render(<StarTravelScreen {...base} legsRemaining={2} />);
    expect(screen.getByText('2 legs remaining')).toBeInTheDocument();
  });

  it('lists the While you wait cards, and omits the section when there are none', () => {
    const { rerender } = render(<StarTravelScreen {...base} />);
    expect(screen.queryByRole('region', { name: 'While you wait' })).not.toBeInTheDocument();
    rerender(
      <StarTravelScreen
        {...base}
        waitCards={[
          { id: 'c1', title: 'Deliver: Amara Okafor', detail: 'Pays 480 CR on arrival' },
          { id: 'system', title: 'Kepler Details', detail: '2 planets · 0 moons', chips: ['Iron'] },
        ]}
      />
    );
    const list = within(screen.getByRole('region', { name: 'While you wait' }));
    expect(list.getAllByRole('listitem')).toHaveLength(2);
    expect(list.getByText('Pays 480 CR on arrival')).toBeInTheDocument();
    expect(list.getByText('Kepler Details')).toBeInTheDocument();
    expect(list.getByText('Iron')).toBeInTheDocument();
  });

  it('hides the While you wait list on the desktop deck', () => {
    render(
      <StarTravelScreen
        {...base}
        waitCards={[{ id: 'system', title: 'Kepler Details', detail: '???' }]}
      />
    );
    expect(screen.getByRole('region', { name: 'While you wait', hidden: true })).toHaveClass(
      'xl:hidden'
    );
  });

  it('shows ??? for an unscanned destination without any element chips', () => {
    render(
      <StarTravelScreen
        {...base}
        waitCards={[{ id: 'system', title: 'Kepler Details', detail: '???' }]}
      />
    );
    const list = within(screen.getByRole('region', { name: 'While you wait' }));
    expect(list.getByText('???')).toBeInTheDocument();
    expect(list.queryByText('Iron')).not.toBeInTheDocument();
  });

  it('floats the countdown over the bottom of the live map, which stays tappable above it', () => {
    render(<StarTravelScreen {...base} />);
    const overlay = screen.getByTestId('transit-info');
    expect(overlay.className).toContain('pointer-events-none');
    expect(overlay.className).toContain('absolute');
    expect(within(overlay).getByText('Arrives in 2:57')).toBeInTheDocument();
  });
});
