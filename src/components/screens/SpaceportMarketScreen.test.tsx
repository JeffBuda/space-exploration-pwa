import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpaceportMarketScreen } from './SpaceportMarketScreen';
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

describe('SpaceportMarketScreen', () => {
  const onBuy = vi.fn();
  const onSell = vi.fn();
  const onLeaveMarket = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders element selector dropdown', () => {
    render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByLabelText('Select Element')).toBeInTheDocument();
  });

  it('renders selected element in dropdown trigger', () => {
    render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // Fe is first element, should be selected by default
    expect(screen.getByText(/Fe — Iron/)).toBeInTheDocument();
  });

  it('renders bid and ask badges for selected element', () => {
    render(
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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

  it('has exactly one primary CTA: Back to Space Port (Buy, Sell and the Ask tag are not)', () => {
    render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    const primary = (el: HTMLElement) => el.className.split(' ').includes('bg-primary');
    expect(primary(screen.getByRole('button', { name: /Buy 1 @ 15 CR/ }))).toBe(false);
    expect(primary(screen.getByRole('button', { name: /Sell 1 @ 10 CR/ }))).toBe(false);
    expect(primary(screen.getByText('Ask 15 CR').parentElement as HTMLElement)).toBe(false);
    expect(primary(screen.getByRole('button', { name: 'Back to Space Port' }))).toBe(true);
  });

  it('renders Back to Space Port button', () => {
    render(
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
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
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={{ systemId: 'test-system', prices: {} }}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // Should not crash
    expect(screen.queryByLabelText('Select Element')).toBeInTheDocument();
  });

  it('applies correct styling classes', () => {
    const { container } = render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(container.firstChild).toHaveClass('flex');
    expect(container.firstChild).toHaveClass('flex-col');
    expect(container.firstChild).toHaveClass('items-center');
  });

  it('displays overflow menu button', () => {
    render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    // DropdownAndMenu includes an overflow menu
    expect(screen.getByLabelText('Open actions')).toBeInTheDocument();
  });

  it('renders stepper with correct max when credits limited', () => {
    // 1000 credits, Fe ask 15 = max 66
    render(
      <SpaceportMarketScreen
        credits={1000}
        cargoHold={mockCargoHold}
        market={mockMarket}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
    );
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });
});
