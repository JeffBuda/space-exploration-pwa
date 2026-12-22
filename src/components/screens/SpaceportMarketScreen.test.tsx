import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpaceportMarketActionDock, SpaceportMarketScreen } from './SpaceportMarketScreen';
import type { PortMarket, PortPrice } from '@/engine/portMarket.types';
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
    owned: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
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
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(6);
    expect(screen.queryByRole('button', { name: /^Buy \d/ })).not.toBeInTheDocument();
  });

  it('has no dropdown or Back to Spaceport button (the CTA lives in the dock)', () => {
    renderMarket();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to Spaceport' })).not.toBeInTheDocument();
  });

  it('lists the Recon Probe tiers first with their credit cost', () => {
    renderMarket();
    const rows = screen.getAllByTestId(/^trade-row-/);
    expect(rows[0]).toHaveAttribute('data-testid', 'trade-row-MK1');
    expect(rows[1]).toHaveAttribute('data-testid', 'trade-row-MK2');
    expect(rows[2]).toHaveAttribute('data-testid', 'trade-row-MK3');
    const recon = row('MK1');
    expect(recon.getByText('Recon Probe Mk I')).toBeInTheDocument();
    expect(recon.getByText('Held 2 · probe')).toBeInTheDocument();
    expect(recon.getByText('Ask 45 CR')).toBeInTheDocument();
  });

  it('omits the probe rows when the port has no probes to sell', () => {
    renderMarket(1000, mockCargoHold, false);
    expect(screen.queryByTestId('trade-row-MK1')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(3);
  });

  it('renders only the elements this Spaceport lists, even when the hold has others', () => {
    renderMarket(1000, [{ symbol: 'Au', quantity: 3 }], false);
    expect(screen.queryByTestId('trade-row-Au')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^trade-row-/)).toHaveLength(3);
  });

  it('notes held elements this Spaceport does not trade, and says where to sell them', () => {
    renderMarket(1000, [...mockCargoHold, { symbol: 'Au', quantity: 3 }]);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('Not traded here');
    expect(note).toHaveTextContent('Au ×3');
    expect(note).toHaveTextContent('Spaceport that does to sell');
  });

  it('shows no note when every held element is listed here', () => {
    renderMarket();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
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
      'trade-row-MK1',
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
    await userEvent.click(screen.getByTestId('trade-row-MK1'));
    expect(screen.queryByRole('radio', { name: 'Sell' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buy 2 Recon Probe Mk I · 90 CR' }));
    expect(probeBuy).toHaveBeenCalledTimes(2);
    expect(probeBuy).toHaveBeenCalledWith('recon_mk1');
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
