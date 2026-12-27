import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ELEMENTS } from '@/lib/elements';
import { RevealCard, type RevealCardProps } from './RevealCard';

const iron = ELEMENTS.find((e) => e.symbol === 'Fe');
if (!iron) throw new Error('fixture: iron');

const props: RevealCardProps = {
  element: iron,
  period: 4,
  group: 8,
  discoveredCount: 48,
  totalCount: 118,
  neighbours: [
    { symbol: 'Mn', atomicNumber: 25, discovered: true },
    { symbol: 'Fe', atomicNumber: 26, discovered: true },
    { symbol: 'Co', atomicNumber: 27, discovered: false },
  ],
};

describe('RevealCard', () => {
  it('shows the element, its place in the table and the Codex count', () => {
    render(<RevealCard {...props} />);
    expect(screen.getByText('Iron')).toBeInTheDocument();
    expect(screen.getByText(/Period 4 · Group 8/)).toBeInTheDocument();
    expect(screen.getByText('Codex 48 / 118')).toBeInTheDocument();
  });

  it('lists the row neighbours, marking which are already in the Codex', () => {
    render(<RevealCard {...props} />);
    const row = screen.getByRole('list', { name: 'Nearby elements' });
    expect(within(row).getAllByRole('listitem')).toHaveLength(3);
    expect(within(row).getByTitle('Not found yet')).toHaveTextContent('Co');
  });

  it('calls an f-block element f-block, not a group', () => {
    const lanthanum = ELEMENTS.find((e) => e.symbol === 'La');
    if (!lanthanum) throw new Error('fixture: La');
    render(<RevealCard {...props} element={lanthanum} period={6} group={null} />);
    expect(screen.getByText(/Period 6 · f-block/)).toBeInTheDocument();
  });
});
