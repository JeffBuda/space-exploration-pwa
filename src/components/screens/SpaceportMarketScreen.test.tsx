import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpaceportMarketActionDock, SpaceportMarketScreen } from './SpaceportMarketScreen';
import type { PortMarket, PortPrice } from '@/lib/market';
import type { ProbeTradeView } from '@/lib/probeView';

const price = (
  symbol: string,
  name: string,
  atomicNumber: number,
  bid: number,
  ask: number
): PortPrice => ({
  symbol,
  name,
  bid,
  ask,
  atomicNumber,
  rarity: 'common',
  extractionDuration: 30,
  baselineValue: bid,
});

const mockMarket: PortMarket = {
  systemId: 'test-system',
  prices: {
    Fe: price('Fe', 'Iron', 26, 10, 15),
    He: price('He', 'Helium', 2, 20, 30),
    C: price('C', 'Carbon', 6, 15, 25),
  },
};

const mockCargoHold = [
  { symbol: 'Fe', quantity: 50 },
  { symbol: 'He', quantity: 10 },
];

const row = (symbol: string) => within(screen.getByTestId(`trade-row-${symbol}`));

describe('SpaceportMarketScreen', () => {
  const onBuy = vi.fn();
  const onSell = vi.fn();
  const probeBuy = vi.fn();
  const probeTrade: ProbeTradeView = {
    credits: 1000,
    owned: { recon: 2, survey: 0 },
    onBuy: probeBuy,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderMarket(credits = 1000, cargoHold = mockCargoHold, withProbes = true) {
    return render(
      <SpaceportMarketScreen
        credits={credits}
        cargoHold={cargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        probeTrade={withProbes ? { ...probeTrade, credits } : undefined}
      />
    );
  }

  it('lists every element as one row: symbol, name, rarity, bid, ask, Buy and Sell', () => {
    renderMarket();
    const fe = row('Fe');
    expect(fe.getByText('Fe')).toBeInTheDocument();
    expect(fe.getByText('Iron')).toBeInTheDocument();
    expect(fe.getByText('common')).toBeInTheDocument();
    expect(fe.getByText('Bid 10 CR')).toBeInTheDocument();
    expect(fe.getByText('Ask 15 CR')).toBeInTheDocument();
    expect(fe.getByText('Held 50')).toBeInTheDocument();
    expect(fe.getByRole('button', { name: 'Buy 1 Iron @ 15 CR' })).toBeEnabled();
    expect(fe.getByRole('button', { name: 'Sell 1 Iron @ 10 CR' })).toBeEnabled();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(5);
  });

  it('has no dropdown, stepper or Back to Space Port button (the CTA lives in the dock)', () => {
    renderMarket();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to Space Port' })).not.toBeInTheDocument();
  });

  it('lists the Recon and Survey probes first, sell-disabled, with their credit cost', () => {
    renderMarket();
    const rows = screen.getAllByTestId(/^trade-row-/);
    expect(rows[0]).toHaveAttribute('data-testid', 'trade-row-RCN');
    expect(rows[1]).toHaveAttribute('data-testid', 'trade-row-SVY');
    const recon = row('RCN');
    expect(recon.getByText('Recon Probe')).toBeInTheDocument();
    expect(recon.getByText('Held 2')).toBeInTheDocument();
    expect(recon.getByText('Ask 45 CR')).toBeInTheDocument();
    expect(recon.getByRole('button', { name: /^Sell/ })).toBeDisabled();
  });

  it('omits the probe rows when the port has no probes to sell', () => {
    renderMarket(1000, mockCargoHold, false);
    expect(screen.queryByTestId('trade-row-RCN')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(3);
  });

  it('buys and sells one unit of an element from its own row', async () => {
    renderMarket();
    await userEvent.click(row('Fe').getByRole('button', { name: 'Buy 1 Iron @ 15 CR' }));
    expect(onBuy).toHaveBeenCalledWith('Fe', 1, 15, 26);
    await userEvent.click(row('Fe').getByRole('button', { name: 'Sell 1 Iron @ 10 CR' }));
    expect(onSell).toHaveBeenCalledWith('Fe', 1, 10, 26);
  });

  it('trades the chosen units per tap and Max spends all credits / sells the whole hold', async () => {
    renderMarket(100);
    await userEvent.click(screen.getByRole('radio', { name: '5' }));
    await userEvent.click(row('Fe').getByRole('button', { name: 'Buy 5 Iron @ 15 CR' }));
    expect(onBuy).toHaveBeenLastCalledWith('Fe', 5, 15, 26);
    await userEvent.click(screen.getByRole('radio', { name: 'Max' }));
    await userEvent.click(row('Fe').getByRole('button', { name: 'Buy 6 Iron @ 15 CR' }));
    expect(onBuy).toHaveBeenLastCalledWith('Fe', 6, 15, 26);
    await userEvent.click(row('Fe').getByRole('button', { name: 'Sell 50 Iron @ 10 CR' }));
    expect(onSell).toHaveBeenLastCalledWith('Fe', 50, 10, 26);
  });

  it('disables Buy when credits fall short and Sell when none is held', () => {
    renderMarket(10, []);
    expect(row('Fe').getByRole('button', { name: /^Buy/ })).toBeDisabled();
    expect(row('Fe').getByRole('button', { name: /^Sell/ })).toBeDisabled();
  });

  it('buys one probe per unit through the probe view', async () => {
    renderMarket();
    await userEvent.click(screen.getByRole('radio', { name: '5' }));
    await userEvent.click(row('RCN').getByRole('button', { name: 'Buy 5 Recon Probe @ 45 CR' }));
    expect(probeBuy).toHaveBeenCalledTimes(5);
    expect(probeBuy).toHaveBeenCalledWith('recon');
    expect(onBuy).not.toHaveBeenCalled();
  });

  it('never sells a probe', async () => {
    renderMarket();
    await userEvent.click(row('RCN').getByRole('button', { name: /^Sell/ }));
    expect(onSell).not.toHaveBeenCalled();
  });

  it('handles an empty market', () => {
    render(
      <SpaceportMarketScreen credits={5} market={{ systemId: 's', prices: {} }} onBuy={onBuy} />
    );
    expect(screen.queryAllByTestId(/^trade-row-/)).toHaveLength(0);
  });
});

describe('SpaceportMarketActionDock', () => {
  it('Back to Space Port is the one primary CTA and calls onLeaveMarket', async () => {
    const onLeaveMarket = vi.fn();
    render(<SpaceportMarketActionDock onLeaveMarket={onLeaveMarket} />);
    const back = screen.getByRole('button', { name: 'Back to Space Port' });
    expect(back.className.split(' ')).toContain('bg-primary');
    await userEvent.click(back);
    expect(onLeaveMarket).toHaveBeenCalledTimes(1);
  });
});
