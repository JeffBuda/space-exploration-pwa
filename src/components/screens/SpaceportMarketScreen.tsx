import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { TradeRow } from '@/components/elements/TradeRow';
import type { PortMarket } from '@/lib/market';
import type { ProbeTradeView } from '@/lib/probeView';
import {
  TRADE_QUANTITY_OPTIONS,
  buildMarketRows,
  buyQuantity,
  canBuyRow,
  canSellRow,
  sellQuantity,
  type MarketRow,
  type TradeQuantityPreset,
} from '@/lib/marketRows';

interface SpaceportMarketScreenProps {
  /** HUD bar: current credits */
  credits: number;
  cargoHold?: { symbol: string; quantity: number }[];
  market: PortMarket;
  onBuy?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  onSell?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  /** Recon / Survey probes are sold as rows of the list; omitted at ports without them. */
  probeTrade?: ProbeTradeView;
}

interface MarketRowItemProps {
  row: MarketRow;
  credits: number;
  preset: TradeQuantityPreset;
  onBuyRow: (row: MarketRow, quantity: number) => void;
  onSellRow: (row: MarketRow, quantity: number) => void;
}

function MarketRowItem({ row, credits, preset, onBuyRow, onSellRow }: MarketRowItemProps) {
  const buyQty = buyQuantity(preset, credits, row.ask);
  const sellQty = sellQuantity(preset, row.owned);
  return (
    <TradeRow
      name={row.name}
      abbreviation={row.abbreviation}
      rarity={row.rarity}
      bid={row.bid}
      ask={row.ask}
      owned={row.owned}
      buyQuantity={buyQty}
      sellQuantity={sellQty}
      canBuy={canBuyRow(row, credits, buyQty)}
      canSell={canSellRow(row, sellQty)}
      onBuy={() => onBuyRow(row, buyQty)}
      onSell={() => onSellRow(row, sellQty)}
    />
  );
}

/**
 * SpaceportMarketScreen — static seeded bid/ask market at the current port
 * (SPACEPORT_MARKET). Bid within [0.70x, 1.40x] base value, ask within
 * [1.10x, 1.80x], whole-integer CR, ask strictly above bid. Every element — and the
 * Recon / Survey probes — is one TradeRow (symbol, name, rarity, bid, ask, Buy, Sell); a
 * quantity picker sets how many units each Buy / Sell tap trades. Buy / Sell dispatch
 * EXECUTE_TRADE (BUY_PROBE for probes) and credits/cargo update immediately. The Back to
 * Space Port CTA (LEAVE_MARKET → SPACEPORT_WELCOME) lives in the Screen's action dock.
 */
export function SpaceportMarketScreen({
  credits,
  cargoHold,
  market,
  onBuy,
  onSell,
  probeTrade,
}: SpaceportMarketScreenProps) {
  const [preset, setPreset] = useState<TradeQuantityPreset>('1');
  const rows = buildMarketRows(market, cargoHold, probeTrade?.owned);

  const buyRow = (row: MarketRow, quantity: number) => {
    if (row.kind === 'probe') {
      for (let unit = 0; unit < quantity; unit++) probeTrade?.onBuy(row.tierId);
      return;
    }
    onBuy?.(row.symbol, quantity, row.ask, row.atomicNumber);
  };
  const sellRow = (row: MarketRow, quantity: number) => {
    if (row.kind === 'element' && row.bid !== null) {
      onSell?.(row.symbol, quantity, row.bid, row.atomicNumber);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-secondary-foreground">Units per trade</span>
        <PillGroup
          ariaLabel="Units per trade"
          value={preset}
          onChange={(next) => next && setPreset(next as TradeQuantityPreset)}
          options={[...TRADE_QUANTITY_OPTIONS]}
          className="gap-1"
          itemClassName="min-w-[44px]"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        {rows.map((row) => (
          <MarketRowItem
            key={row.id}
            row={row}
            credits={credits}
            preset={preset}
            onBuyRow={buyRow}
            onSellRow={sellRow}
          />
        ))}
      </div>
    </div>
  );
}

/** Action dock: Back to Space Port (right-aligned on desktop by the deck's dock rules). */
export function SpaceportMarketActionDock({ onLeaveMarket }: { onLeaveMarket?: () => void }) {
  return (
    <ActionButton variant="default" className="w-full" onClick={onLeaveMarket}>
      Back to Space Port
    </ActionButton>
  );
}
