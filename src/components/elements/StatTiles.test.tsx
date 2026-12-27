import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { StatTiles } from './StatTiles';

describe('StatTiles', () => {
  it('renders each fact as a labelled tile in a definition list', () => {
    render(
      <StatTiles
        ariaLabel="Colony payout per hour"
        facts={[
          { label: 'Pays now at 0%', value: '0 CR/hr' },
          { label: 'Pays at 1%', value: '15 CR/hr' },
        ]}
      />
    );
    const list = screen.getByLabelText('Colony payout per hour');
    expect(within(list).getByText('Pays now at 0%')).toBeInTheDocument();
    expect(within(list).getByText('15 CR/hr')).toBeInTheDocument();
  });

  it('colours a toned value and highlights an emphasised tile', () => {
    render(
      <StatTiles
        facts={[
          { label: 'Now', value: '0 CR/hr' },
          { label: 'Next', value: '15 CR/hr', tone: 'success', emphasis: true },
        ]}
      />
    );
    expect(screen.getByText('15 CR/hr')).toHaveClass('text-success', 'font-bold');
    expect(screen.getByText('Next').parentElement).toHaveClass('bg-primary/10');
    expect(screen.getByText('0 CR/hr')).toHaveClass('text-foreground');
  });

  it.each([
    [1, 'grid-cols-1'],
    [2, 'grid-cols-2'],
    [3, 'grid-cols-3'],
    [4, 'grid-cols-2'],
  ])('lays %i tiles out with %s', (count, expected) => {
    const facts = Array.from({ length: count }, (_, i) => ({ label: `L${String(i)}`, value: 'v' }));
    render(<StatTiles facts={facts} ariaLabel="tiles" />);
    expect(screen.getByLabelText('tiles')).toHaveClass(expected);
  });
});
