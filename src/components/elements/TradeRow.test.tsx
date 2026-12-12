import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TradeRow, type TradeRowProps } from './TradeRow';

const BASE: TradeRowProps = {
  name: 'Iron',
  abbreviation: 'Fe',
  rarity: 'common',
  owned: 3,
  bid: 10,
  ask: 15,
  onSelect: vi.fn(),
};

describe('TradeRow', () => {
  it('shows symbol, name, rarity, hold, ask and bid in one tap target', () => {
    render(<TradeRow {...BASE} />);
    const row = within(screen.getByTestId('trade-row-Fe'));
    for (const text of ['Fe', 'Iron', 'Held 3 · common', 'Ask 15 CR', 'Bid 10 CR']) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: /^Trade Iron, common, held 3, ask 15 CR/ })).toBe(
      screen.getByTestId('trade-row-Fe')
    );
  });

  it('calls onSelect when tapped', async () => {
    const onSelect = vi.fn();
    render(<TradeRow {...BASE} onSelect={onSelect} />);
    await userEvent.click(screen.getByTestId('trade-row-Fe'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('shows a dash for a missing bid', () => {
    render(<TradeRow {...BASE} bid={null} rarity="probe" />);
    expect(screen.getByText('Bid —')).toBeInTheDocument();
  });

  it('flags ★ New and contract needs, and tints a cheap ask', () => {
    render(<TradeRow {...BASE} isNew neededForContract askVsAveragePct={25} cheap />);
    expect(screen.getByText('★ New')).toBeInTheDocument();
    expect(screen.getByText('Contract')).toBeInTheDocument();
    expect(screen.getByText('+25% vs avg').className).toContain('text-success');
  });

  it('leaves out the flags and the percentage by default, and keeps a plain tone when not cheap', () => {
    const { rerender } = render(<TradeRow {...BASE} />);
    expect(screen.queryByText('★ New')).not.toBeInTheDocument();
    expect(screen.queryByText(/vs avg/)).not.toBeInTheDocument();
    rerender(<TradeRow {...BASE} askVsAveragePct={-5} />);
    expect(screen.getByText('-5% vs avg').className).not.toContain('text-success');
  });

  it('falls back to a neutral rarity tone for an unknown label', () => {
    render(<TradeRow {...BASE} rarity="mythic" />);
    expect(screen.getByText('Fe').parentElement?.className).toContain('bg-muted');
  });
});
