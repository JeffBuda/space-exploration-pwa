import { useCallback, useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';
import type { PortMarket, PortPrice } from '@/lib/market';

interface SpaceportMarketScreenProps {
  credits: number;
  cargoHold?: { symbol: string; quantity: number }[];
  market: PortMarket;
  onBuy?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  onSell?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
}

/**
 * SpaceportMarketScreen — static seeded bid/ask market at the current port
 * (SPACEPORT_MARKET). Bid within [0.70x, 1.40x] base value, ask within
 * [1.10x, 1.80x], whole-integer CR, ask strictly above bid. Element
 * selector with -1 / +1 / MAX integer quantity stepper; Buy / Sell dispatch
 * EXECUTE_TRADE and credits/cargo update immediately.
 *
 * The element selector, quantity stepper, Buy, and Sell stay in the scrollable
 * middle area; Leave Market moves to the action dock (see
 * SpaceportMarketScreenActionDock).
 */

function canBuy(price: PortPrice | undefined, credits: number, qty: number): boolean {
  return !!price && qty >= 1 && credits >= price.ask * qty;
}

function canSell(price: PortPrice | undefined, cargoQty: number, qty: number): boolean {
  return !!price && qty >= 1 && cargoQty >= qty;
}

function priceDisplay(price: PortPrice | undefined): { bid: number; ask: number } {
  return { bid: price?.bid ?? 0, ask: price?.ask ?? 0 };
}

function cargoQtyFor(
  cargoHold: { symbol: string; quantity: number }[] | undefined,
  symbol: string
): number {
  return cargoHold?.find((c) => c.symbol === symbol)?.quantity ?? 0;
}

export function SpaceportMarketScreen({
  credits = 0,
  cargoHold,
  market,
  onBuy,
  onSell,
}: SpaceportMarketScreenProps) {
  const [selectedSymbol, setSelectedSymbol] = useState(Object.keys(market.prices)[0] ?? 'Fe');
  const [qty, setQty] = useState(1);

  const price = market.prices[selectedSymbol];
  const cargoQty = cargoQtyFor(cargoHold, selectedSymbol);
  const buyMax = price ? Math.floor(credits / price.ask) : 0;
  const stepMax = Math.max(buyMax, cargoQty, 1);

  const handleSelectElement = useCallback((value: string) => {
    setSelectedSymbol(value);
    setQty(1);
  }, []);

  const handleBuy = useCallback(() => {
    if (!price || qty < 1 || credits < price.ask * qty) return;
    onBuy?.(selectedSymbol, qty, price.ask, price.atomicNumber);
  }, [price, selectedSymbol, qty, credits, onBuy]);

  const handleSell = useCallback(() => {
    if (!price || qty < 1 || cargoQty < qty) return;
    onSell?.(selectedSymbol, qty, price.bid, price.atomicNumber);
  }, [price, selectedSymbol, qty, cargoQty, onSell]);

  const { bid, ask } = priceDisplay(price);

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <DropdownAndMenu
        value={selectedSymbol}
        onSelect={handleSelectElement}
        placeholder="Select Element"
        options={Object.values(market.prices).map((p) => ({
          value: p.symbol,
          label: `${p.symbol} — ${p.name} (bid ${p.bid} CR · ask ${p.ask} CR)`,
        }))}
      />
      <div className="flex gap-2 text-xs text-muted-foreground">
        <StatusBadge tone="secondary" compact>
          Bid {bid} CR
        </StatusBadge>
        <StatusBadge tone="default" compact>
          Ask {ask} CR
        </StatusBadge>
      </div>
      <InputControls.Stepper
        value={qty}
        min={1}
        max={stepMax}
        onChange={setQty}
        label="Quantity"
        disabled={stepMax < 1}
        maxButtonLabel="Max"
      />
      <div className="flex w-full gap-2">
        <ActionButton
          variant="default"
          className="flex-1"
          disabled={!canBuy(price, credits, qty)}
          onClick={handleBuy}
        >
          Buy {qty} @ {ask} CR
        </ActionButton>
        <ActionButton
          variant="secondary"
          className="flex-1"
          disabled={!canSell(price, cargoQty, qty)}
          onClick={handleSell}
        >
          Sell {qty} @ {bid} CR
        </ActionButton>
      </div>
    </div>
  );
}

interface SpaceportMarketScreenActionDockProps {
  onLeaveMarket?: () => void;
}

/**
 * SpaceportMarketScreenActionDock — state-change action bar for the spaceport
 * market. Primary: Leave Market.
 */
export function SpaceportMarketScreenActionDock({
  onLeaveMarket,
}: SpaceportMarketScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      {onLeaveMarket && (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onLeaveMarket}
        >
          Leave Market
        </ActionButton>
      )}
    </div>
  );
}
