import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CargoHoldList } from './CargoHoldList';

describe('CargoHoldList', () => {
  it('lays each row out as abbreviation, full name, rarity, right-justified count', () => {
    render(
      <CargoHoldList
        cargoHold={[
          { symbol: 'Fe', quantity: 44 },
          { symbol: 'Tm', quantity: 1 },
        ]}
      />
    );
    const ironRow = screen.getByText('Iron').parentElement as HTMLElement;
    expect(ironRow).toHaveTextContent('Fe');
    expect(ironRow).toHaveTextContent('common');
    expect(screen.getByText('44')).toHaveClass('ml-auto', 'text-right');
    expect(screen.getByText('Thulium')).toBeInTheDocument();
    expect(screen.getByText('epic')).toBeInTheDocument();
    // DOM order is the visual order: abbrev, name, rarity, count last.
    const cells = Array.from(ironRow.children).map((c) => c.textContent);
    expect(cells).toEqual(['Fe', 'Iron', 'common', '44']);
  });

  it('shows an empty-hold note when nothing is aboard', () => {
    render(<CargoHoldList cargoHold={[]} />);
    expect(screen.getByText('Empty hold')).toBeInTheDocument();
  });
});
