import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { StarTravelScreen } from './StarTravelScreen';

const base = {
  fromName: 'Sol',
  toName: 'Kepler',
  legDurationSeconds: 100,
  energyCost: 5,
  remainingSeconds: 50,
  legsRemaining: 0,
};

describe('StarTravelScreen system details', () => {
  it('shows From and To columns with counts and minerals', () => {
    render(
      <StarTravelScreen
        {...base}
        fromInfo={{ name: 'Sol', planets: 8, moons: 3, minerals: ['Iron', 'Helium'] }}
        toInfo={{ name: 'Kepler', planets: 2, moons: 0, minerals: [] }}
      />
    );
    const from = within(screen.getByRole('region', { name: 'From: Sol' }));
    expect(from.getByText('Planets: 8')).toBeInTheDocument();
    expect(from.getByText('Moons: 3')).toBeInTheDocument();
    expect(from.getByText('Minerals: Iron, Helium')).toBeInTheDocument();
    const to = within(screen.getByRole('region', { name: 'To: Kepler' }));
    expect(to.getByText(/Unknown — not scanned/)).toBeInTheDocument();
  });

  it('hides the panel without info', () => {
    render(<StarTravelScreen {...base} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
