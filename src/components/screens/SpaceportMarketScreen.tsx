import { lookup } from '@/lib/records';
import { useCallback, useState, type ReactNode } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { PortMarket, PortPrice } from '@/lib/market';
import type { ProbeBayView } from '@/lib/probeView';
import { ProbeSection } from '@/components/probes/ProbeSection';

export interface SpaceportMarketScreenProps {
  /** HUD bar: current credits */
  credits: number;
  cargoHold?: { symbol: string; quantity: number }[];
  market: PortMarket;
  onBuy?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  onSell?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  onLeaveMarket?: () => void;
  /** Probe Bay (buy unmanned probes); the only place probes are sold. */
  probeBay?: ProbeBayView;
  /** Receives the scrollable content and the always-visible CTA dock to place in the Screen shell. */
  children: (parts: { content: ReactNode; dock: ReactNode }) => ReactNode;
}

/**
 * SpaceportMarketScreen — static seeded bid/ask market at the current port
 * (SPACEPORT_MARKET). Bid within [0.70x, 1.40x] base value, ask within
 * [1.10x, 1.80x], whole-integer CR, ask strictly above bid. Element
 * selector with -1 / +1 / MAX integer quantity stepper; Buy / Sell dispatch
 * EXECUTE_TRADE and credits/cargo update immediately. Elements are picked from a
 * visible pill list. Buy / Sell / Back to Space Port (LEAVE_MARKET → SPACEPORT_WELCOME)
 * live in the action dock so they never scroll; the element picker, stepper and
 * Probe Bay scroll above it.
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

function MarketContent({
  market,
  selectedSymbol,
  onSelect,
  qty,
  setQty,
  stepMax,
  probeBay,
}: {
  market: PortMarket;
  selectedSymbol: string;
  onSelect: (symbol: string) => void;
  qty: number;
  setQty: (qty: number) => void;
  stepMax: number;
  probeBay?: ProbeBayView;
}) {
  const { bid, ask } = priceDisplay(market.prices[selectedSymbol]);
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <InputControls.PillGroup
        value={selectedSymbol}
        onChange={(v) => v && onSelect(v)}
        options={Object.values(market.prices).map((p) => ({
          value: p.symbol,
          label: `${p.symbol} · ${p.name}`,
        }))}
      />
      <div className="flex gap-2 text-xs text-muted-foreground">
        <StatusBadge tone="secondary" compact>
          Bid {bid} CR
        </StatusBadge>
        <StatusBadge tone="outline" compact>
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
      <ProbeSection bay={probeBay} />
    </div>
  );
}

function MarketDock({
  qty,
  bid,
  ask,
  canBuyNow,
  canSellNow,
  onBuy,
  onSell,
  onLeaveMarket,
}: {
  qty: number;
  bid: number;
  ask: number;
  canBuyNow: boolean;
  canSellNow: boolean;
  onBuy: () => void;
  onSell: () => void;
  onLeaveMarket?: () => void;
}) {
  return (
    <ActionDockGrid>
      <ActionButton variant="secondary" disabled={!canSellNow} onClick={onSell}>
        Sell {qty} @ {bid} CR
      </ActionButton>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onLeaveMarket}>
          Back to Space Port
        </ActionButton>
      </DockBack>
      <ActionButton variant="default" disabled={!canBuyNow} onClick={onBuy}>
        Buy {qty} @ {ask} CR
      </ActionButton>
    </ActionDockGrid>
  );
}

export function SpaceportMarketScreen({
  credits,
  cargoHold,
  market,
  onBuy,
  onSell,
  onLeaveMarket,
  probeBay,
  children,
}: SpaceportMarketScreenProps) {
  const [selectedSymbol, setSelectedSymbol] = useState(Object.keys(market.prices)[0] ?? 'Fe');
  const [qty, setQty] = useState(1);

  const price = lookup(market.prices, selectedSymbol);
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

  return children({
    content: (
      <MarketContent
        market={market}
        selectedSymbol={selectedSymbol}
        onSelect={handleSelectElement}
        qty={qty}
        setQty={setQty}
        stepMax={stepMax}
        probeBay={probeBay}
      />
    ),
    dock: (
      <MarketDock
        qty={qty}
        bid={bid}
        ask={ask}
        canBuyNow={canBuy(price, credits, qty)}
        canSellNow={canSell(price, cargoQty, qty)}
        onBuy={handleBuy}
        onSell={handleSell}
        onLeaveMarket={onLeaveMarket}
      />
    ),
  });
}
