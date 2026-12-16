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
        discoveredElementIds={[26, 2]}
        neededSymbols={new Set(['Fe'])}
        onBuy={onBuy}
        onSell={onSell}
        probeTrade={withProbes ? { ...probeTrade, credits } : undefined}
      />
    );
  }

  it('lists every element as one tap-target row with its ask, bid and hold', () => {
    renderMarket();
    const fe = row('Fe');
    expect(fe.getByText('Fe')).toBeInTheDocument();
    expect(fe.getByText('Iron')).toBeInTheDocument();
    expect(fe.getByText('Held 50 · common')).toBeInTheDocument();
    expect(fe.getByText('Bid 10 CR')).toBeInTheDocument();
    expect(fe.getByText('Ask 15 CR')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /^Buy \d/ })).not.toBeInTheDocument();
  });

  it('has no dropdown or Back to Spaceport button (the CTA lives in the dock)', () => {
    renderMarket();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to Spaceport' })).not.toBeInTheDocument();
  });

  it('lists the Recon and Survey probes first with their credit cost', () => {
    renderMarket();
    const rows = screen.getAllByTestId(/^trade-row-/);
    expect(rows[0]).toHaveAttribute('data-testid', 'trade-row-RCN');
    expect(rows[1]).toHaveAttribute('data-testid', 'trade-row-SVY');
    const recon = row('RCN');
    expect(recon.getByText('Recon Probe')).toBeInTheDocument();
    expect(recon.getByText('Held 2 · probe')).toBeInTheDocument();
    expect(recon.getByText('Ask 45 CR')).toBeInTheDocument();
  });

  it('omits the probe rows when the port has no probes to sell', () => {
    renderMarket(1000, mockCargoHold, false);
    expect(screen.queryByTestId('trade-row-RCN')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(3);
  });

  it('searches by name or symbol and says when nothing matches', async () => {
    renderMarket();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search market' }), 'heli');
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(1);
    expect(screen.getByTestId('trade-row-He')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search market' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search market' }), 'zzz');
    expect(screen.getByText('Nothing matches.')).toBeInTheDocument();
  });

  it('filters to what is held, and to elements new for the Codex', async () => {
    renderMarket();
    await userEvent.click(screen.getByRole('radio', { name: 'In hold' }));
    expect(screen.getAllByTestId(/^trade-row-/).map((el) => el.dataset.testid)).toEqual([
      'trade-row-RCN',
      'trade-row-Fe',
      'trade-row-He',
    ]);
    await userEvent.click(screen.getByRole('radio', { name: '★ For Codex' }));
    expect(screen.getAllByTestId(/^trade-row-/).map((el) => el.dataset.testid)).toEqual([
      'trade-row-C',
    ]);
  });

  it('flags only undiscovered elements ★ New, and elements a contract needs', () => {
    renderMarket();
    expect(row('Fe').queryByText('★ New')).not.toBeInTheDocument();
    expect(row('C').getByText('★ New')).toBeInTheDocument();
    expect(row('Fe').getByText('Contract')).toBeInTheDocument();
  });

  it('buys through the trade sheet and closes it', async () => {
    renderMarket();
    await userEvent.click(screen.getByTestId('trade-row-Fe'));
    await userEvent.click(screen.getByRole('button', { name: 'Buy 1 Iron · 15 CR' }));
    expect(onBuy).toHaveBeenCalledWith('Fe', 1, 15, 26);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sells through the trade sheet at the bid', async () => {
    renderMarket();
    await userEvent.click(screen.getByTestId('trade-row-Fe'));
    await userEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    await userEvent.click(screen.getByRole('button', { name: 'Max' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sell 50 Iron · 500 CR' }));
    expect(onSell).toHaveBeenCalledWith('Fe', 50, 10, 26);
  });

  it('buys one probe per unit through the probe view and never sells a probe', async () => {
    renderMarket();
    await userEvent.click(screen.getByTestId('trade-row-RCN'));
    expect(screen.queryByRole('radio', { name: 'Sell' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buy 2 Recon Probe · 90 CR' }));
    expect(probeBuy).toHaveBeenCalledTimes(2);
    expect(probeBuy).toHaveBeenCalledWith('recon');
    expect(onBuy).not.toHaveBeenCalled();
    expect(onSell).not.toHaveBeenCalled();
  });

  it('ignores a trade when no handler is wired', async () => {
    render(<SpaceportMarketScreen credits={100} market={mockMarket} discoveredElementIds={[26]} />);
    await userEvent.click(screen.getByTestId('trade-row-Fe'));
    await userEvent.click(screen.getByRole('button', { name: 'Buy 1 Iron · 15 CR' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the sheet from Cancel without trading', async () => {
    renderMarket();
    await userEvent.click(screen.getByTestId('trade-row-Fe'));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onBuy).not.toHaveBeenCalled();
  });

  it('handles an empty market', () => {
    render(
      <SpaceportMarketScreen credits={5} market={{ systemId: 's', prices: {} }} onBuy={onBuy} />
    );
    expect(screen.queryAllByTestId(/^trade-row-/)).toHaveLength(0);
    expect(screen.getByText('Nothing matches.')).toBeInTheDocument();
  });
});

describe('SpaceportMarketActionDock', () => {
  it('Back to Spaceport is the one primary CTA and calls onLeaveMarket', async () => {
    const onLeaveMarket = vi.fn();
    render(<SpaceportMarketActionDock onLeaveMarket={onLeaveMarket} />);
    const back = screen.getByRole('button', { name: 'Back to Spaceport' });
    expect(back.className.split(' ')).toContain('bg-primary');
    await userEvent.click(back);
    expect(onLeaveMarket).toHaveBeenCalledTimes(1);
  });
});

describe('SpaceportMarketScreen subset market', () => {
  const subsetMarket: PortMarket = {
    systemId: 'subset-port',
    prices: { Fe: price('Fe', 'Iron', 26, 10, 15), C: price('C', 'Carbon', 6, 15, 25) },
  };

  it('renders only the elements the port trades and counts them', () => {
    render(<SpaceportMarketScreen credits={500} market={subsetMarket} />);
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(2);
    expect(screen.queryByTestId('trade-row-He')).not.toBeInTheDocument();
    expect(screen.getByText('2 elements traded here')).toBeInTheDocument();
    expect(screen.queryByText(/not traded here\./)).not.toBeInTheDocument();
  });

  it('tells the player which held elements need another Spaceport', () => {
    const hold = [
      { symbol: 'Fe', quantity: 2 },
      { symbol: 'Au', quantity: 1 },
      { symbol: 'Pt', quantity: 3 },
    ];
    render(<SpaceportMarketScreen credits={500} cargoHold={hold} market={subsetMarket} />);
    const notice = within(screen.getByTestId('market-coverage'));
    expect(notice.getByText('2 in hold not traded here')).toBeInTheDocument();
    expect(
      notice.getByText(/does not trade Au, Pt\. Travel to another Spaceport to sell them\./)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('trade-row-Au')).not.toBeInTheDocument();
  });

  it('uses the singular for one stranded element', () => {
    render(
      <SpaceportMarketScreen
        credits={500}
        cargoHold={[{ symbol: 'Au', quantity: 1 }]}
        market={subsetMarket}
      />
    );
    expect(
      screen.getByText(/does not trade Au\. Travel to another Spaceport to sell it\./)
    ).toBeInTheDocument();
  });
});
