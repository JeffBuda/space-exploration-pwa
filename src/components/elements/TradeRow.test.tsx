import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TradeRow, type TradeRowProps } from './TradeRow';

const BASE: TradeRowProps = {
  name: 'Iron',
  abbreviation: 'Fe',
  rarity: 'common',
  bid: 10,
  ask: 15,
  owned: 3,
  buyQuantity: 2,
  sellQuantity: 3,
  canBuy: true,
  canSell: true,
  onBuy: vi.fn(),
  onSell: vi.fn(),
};

describe('TradeRow', () => {
  it('puts abbreviation, name, rarity, bid, ask, Buy and Sell in one row', () => {
    render(<TradeRow {...BASE} />);
    const row = within(screen.getByTestId('trade-row-Fe'));
    for (const text of ['Fe', 'Iron', 'common', 'Held 3', 'Bid 10 CR', 'Ask 15 CR']) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
    expect(row.getByRole('button', { name: 'Buy 2 Iron @ 15 CR' })).toHaveTextContent('Buy 2');
    expect(row.getByRole('button', { name: 'Sell 3 Iron @ 10 CR' })).toHaveTextContent('Sell 3');
  });

  it('fires Buy and Sell, and respects disabled states', async () => {
    const onBuy = vi.fn();
    const onSell = vi.fn();
    const { rerender } = render(<TradeRow {...BASE} onBuy={onBuy} onSell={onSell} />);
    await userEvent.click(screen.getByRole('button', { name: /^Buy/ }));
    await userEvent.click(screen.getByRole('button', { name: /^Sell/ }));
    expect(onBuy).toHaveBeenCalledTimes(1);
    expect(onSell).toHaveBeenCalledTimes(1);
    rerender(<TradeRow {...BASE} canBuy={false} canSell={false} />);
    expect(screen.getByRole('button', { name: /^Buy/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Sell/ })).toBeDisabled();
  });

  it('shows a dash for a missing bid and drops the count from a zero-unit button', () => {
    render(<TradeRow {...BASE} bid={null} buyQuantity={0} sellQuantity={0} rarity="probe" />);
    expect(screen.getByText('Bid —')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Buy/ })).toHaveTextContent(/^Buy$/);
    expect(screen.getByRole('button', { name: /^Sell/ })).toHaveTextContent(/^Sell$/);
  });

  it('falls back to a neutral rarity tone for an unknown label', () => {
    render(<TradeRow {...BASE} rarity="mythic" />);
    expect(screen.getByText('mythic').parentElement?.className).toContain('bg-muted');
  });
});
