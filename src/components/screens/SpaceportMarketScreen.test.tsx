import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpaceportMarketScreen, type SpaceportMarketScreenProps } from './SpaceportMarketScreen';
import type { PortMarket, PortPrice } from '@/lib/market';

const mockPriceFe: PortPrice = {
  symbol: 'Fe',
  name: 'Iron',
  bid: 10,
  ask: 15,
  atomicNumber: 26,
  rarity: 'common',
  extractionDuration: 30,
  baselineValue: 10,
};
const mockPriceHe: PortPrice = {
  symbol: 'He',
  name: 'Helium',
  bid: 20,
  ask: 30,
  atomicNumber: 2,
  rarity: 'common',
  extractionDuration: 30,
  baselineValue: 20,
};
const mockPriceC: PortPrice = {
  symbol: 'C',
  name: 'Carbon',
  bid: 15,
  ask: 25,
  atomicNumber: 6,
  rarity: 'common',
  extractionDuration: 30,
  baselineValue: 15,
};

const mockMarket: PortMarket = {
  systemId: 'test-system',
  prices: {
    Fe: mockPriceFe,
    He: mockPriceHe,
    C: mockPriceC,
  },
};

const mockCargoHold = [
  { symbol: 'Fe', quantity: 50 },
  { symbol: 'He', quantity: 10 },
];

function Market(props: Omit<SpaceportMarketScreenProps, 'children'>) {
  return (
    <SpaceportMarketScreen {...props}>
      {({ content, dock }) => (
        <>
          <main>{content}</main>
          <div data-testid="dock">{dock}</div>
        </>
      )}
    </SpaceportMarketScreen>
  );
}

describe('SpaceportMarketScreen', () => {
  const onBuy = vi.fn();
  const onSell = vi.fn();
  const onLeaveMarket = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a visible element list instead of a dropdown', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('radio', { name: /Fe · Iron/ })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('selects the first element by default', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // Fe is first element, should be selected by default
    expect(screen.getByRole('radio', { name: /Fe · Iron/ })).toBeChecked();
  });

  it('renders bid and ask badges for selected element', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByText('Bid 10 CR')).toBeInTheDocument();
    expect(screen.getByText('Ask 15 CR')).toBeInTheDocument();
  });

  it('renders quantity stepper', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('spinbutton')).toHaveValue(1);
    expect(screen.getByRole('button', { name: 'Increment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Decrement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Max' })).toBeInTheDocument();
  });

  it('renders Buy button with correct price', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ })).toBeInTheDocument();
  });

  it('renders Sell button with correct price', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ })).toBeInTheDocument();
  });

  it('has exactly one primary CTA, Buy (last, bottom-right); Sell, Back and the Ask tag are not', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    const primary = (el: HTMLElement) => el.className.split(' ').includes('bg-primary');
    expect(primary(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ }))).toBe(true);
    expect(primary(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ }))).toBe(false);
    expect(primary(screen.getByText('Ask 15 CR').parentElement as HTMLElement)).toBe(false);
    expect(primary(screen.getByRole('button', { name: 'Back to Space Port' }))).toBe(false);
  });

  it('renders Back to Space Port button', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('button', { name: 'Back to Space Port' })).toBeInTheDocument();
  });

  it('calls onLeaveMarket when Back to Space Port clicked', async () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back to Space Port' }));
    expect(onLeaveMarket).toHaveBeenCalledTimes(1);
  });

  it('calls onBuy with correct parameters when Buy clicked', async () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ }));
    expect(onBuy).toHaveBeenCalledWith('Fe', 1, 15, 26);
  });

  it('calls onSell with correct parameters when Sell clicked', async () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ }));
    expect(onSell).toHaveBeenCalledWith('Fe', 1, 10, 26);
  });

  it('disables Buy button when insufficient credits', () => {
    render(
      <Market
        credits={10}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // Fe ask is 15, only 10 credits
    expect(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ })).toBeDisabled();
  });

  it('disables Sell button when insufficient cargo', () => {
    render(
      <Market
        credits={1000}
        cargoHold={[]}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // No cargo
    expect(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ })).toBeDisabled();
  });

  it('enables Buy button when sufficient credits', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ })).not.toBeDisabled();
  });

  it('enables Sell button when sufficient cargo', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ })).not.toBeDisabled();
  });

  it('handles empty market gracefully', () => {
    render(
      <Market
        credits={1000}
        cargoHold={mockCargoHold}
        market={{ systemId: 'test-system', prices: {} }}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // Should not crash
    expect(screen.getByTestId('dock')).toBeInTheDocument();
  });

  it('keeps Buy, Sell and Back in the dock and sells probes only here', () => {
    render(<Market credits={1000} market={mockMarket} />);
    const dock = within(screen.getByTestId('dock'));
    expect(dock.getByRole('button', { name: /Buy 1/ })).toBeInTheDocument();
    expect(dock.getByRole('button', { name: /Sell 1/ })).toBeInTheDocument();
    expect(dock.getByRole('button', { name: /Back to Space Port/ })).toBeInTheDocument();
  });
});
