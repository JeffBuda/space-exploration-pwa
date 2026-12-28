import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TradeSheet } from './TradeSheet';
import type { MarketRow } from '@/lib/marketRows';

const IRON: MarketRow = {
  kind: 'element',
  id: 'Fe',
  symbol: 'Fe',
  atomicNumber: 26,
  name: 'Iron',
  abbreviation: 'Fe',
  rarity: 'common',
  bid: 10,
  ask: 15,
  owned: 4,
  askVsAveragePct: 50,
  bidVsAveragePct: 0,
  isNewForCodex: false,
  neededForContract: false,
};

const PROBE: MarketRow = {
  kind: 'probe',
  id: 'probe-recon_mk1',
  tierId: 'recon_mk1',
  name: 'Recon Probe Mk I',
  abbreviation: 'MK1',
  rarity: 'probe',
  bid: null,
  ask: 45,
  owned: 0,
  askVsAveragePct: null,
  bidVsAveragePct: null,
  isNewForCodex: false,
  neededForContract: false,
};

function setup(row: MarketRow, credits = 100) {
  const onTrade = vi.fn();
  const onClose = vi.fn();
  render(<TradeSheet row={row} credits={credits} onClose={onClose} onTrade={onTrade} />);
  return { onTrade, onClose };
}

describe('TradeSheet', () => {
  it('floats mid-screen with a gutter instead of docking to the bottom edge', () => {
    setup(IRON);
    const sheet = screen.getByRole('dialog', { name: 'Trade Iron' });
    expect(sheet).toHaveClass('top-1/2', '-translate-y-1/2');
    expect(sheet).not.toHaveClass('bottom-0');
  });

  it('opens on Buy with one unit, the CTA price and what it leaves', () => {
    setup(IRON);
    expect(screen.getByRole('dialog', { name: 'Trade Iron' })).toBeInTheDocument();
    expect(screen.getByText('Ask 15 CR · Bid 10 CR · Held 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy 1 Iron · 15 CR' })).toBeEnabled();
    expect(screen.getByText("You'll have 85 CR left")).toBeInTheDocument();
    expect(screen.getByText('Hold: 4 → 5')).toBeInTheDocument();
  });

  it('trades the stepped quantity and Max buys everything the credits cover', async () => {
    const { onTrade } = setup(IRON);
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    expect(screen.getByRole('button', { name: 'Buy 2 Iron · 30 CR' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Max' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buy 6 Iron · 90 CR' }));
    expect(onTrade).toHaveBeenCalledWith(IRON, 'buy', 6);
  });

  it('switches to Sell against the bid, capped at the hold', async () => {
    const { onTrade } = setup(IRON);
    await userEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    await userEvent.click(screen.getByRole('button', { name: 'Max' }));
    expect(screen.getByText("You'll have 140 CR")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sell 4 Iron · 40 CR' }));
    expect(onTrade).toHaveBeenCalledWith(IRON, 'sell', 4);
  });

  it('blocks a buy the credits cannot cover and says why', () => {
    setup(IRON, 10);
    expect(screen.getByRole('button', { name: 'Buy Iron' })).toBeDisabled();
    expect(screen.getByText('Not enough credits for one unit.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Decrement' })).toBeDisabled();
  });

  it('blocks a sell when nothing is held', async () => {
    setup({ ...IRON, owned: 0 });
    await userEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    expect(screen.getByRole('button', { name: 'Sell Iron' })).toBeDisabled();
    expect(screen.getByText('Nothing in your hold to sell.')).toBeInTheDocument();
  });

  it('offers a probe for purchase only', () => {
    setup(PROBE);
    expect(screen.queryByRole('radio', { name: 'Sell' })).not.toBeInTheDocument();
    expect(screen.getByText('Ask 45 CR · not bought here · Held 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy 1 Recon Probe Mk I · 45 CR' })).toBeEnabled();
  });

  it('closes from Cancel and from Escape', async () => {
    const { onClose } = setup(IRON);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
