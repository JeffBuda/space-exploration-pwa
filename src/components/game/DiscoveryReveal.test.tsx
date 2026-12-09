import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { DiscoveryReveal } from './DiscoveryReveal';

const gold = ELEMENTS.find((e) => e.symbol === 'Au');
if (!gold) throw new Error('fixture: gold');

const card = {
  element: gold,
  period: 6,
  group: 11,
  discoveredCount: 3,
  totalCount: 118,
  neighbours: [{ symbol: 'Au', atomicNumber: 79, discovered: true }],
  hint: null,
};

function setup() {
  const onKeepMining = vi.fn();
  const onViewCodex = vi.fn();
  render(<DiscoveryReveal card={card} onKeepMining={onKeepMining} onViewCodex={onViewCodex} />);
  return { onKeepMining, onViewCodex };
}

describe('DiscoveryReveal', () => {
  it('announces the new element in a dialog', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'New element discovered' })).toBeInTheDocument();
    expect(screen.getByText('Gold joins your Codex.')).toBeInTheDocument();
  });

  it('Keep mining and View Codex each fire once', async () => {
    const { onKeepMining, onViewCodex } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Keep mining' }));
    expect(onKeepMining).toHaveBeenCalledTimes(1);
    expect(onViewCodex).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'View Codex' }));
    expect(onViewCodex).toHaveBeenCalledTimes(1);
  });

  it('Escape closes it as Keep mining', async () => {
    const { onKeepMining } = setup();
    await userEvent.keyboard('{Escape}');
    expect(onKeepMining).toHaveBeenCalledTimes(1);
  });
});
