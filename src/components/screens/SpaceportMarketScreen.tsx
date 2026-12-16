import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup, SearchField } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { TradeRow } from '@/components/elements/TradeRow';
import { TradeSheet } from '@/components/game/TradeSheet';
import type { PortMarket } from '@/engine/portMarket.types';
import type { ProbeTradeView } from '@/lib/probeView';
import {
  MARKET_FILTER_OPTIONS,
  buildMarketRows,
  filterMarketRows,
  isCheapAsk,
  parseMarketFilter,
  untradedHoldings,
  type MarketFilter,
  type MarketRow,
  type TradeMode,
} from '@/lib/marketRows';

interface SpaceportMarketScreenProps {
  /** HUD bar: current credits */
  credits: number;
  cargoHold?: { symbol: string; quantity: number }[];
  market: PortMarket;
  /** Atomic numbers already in the Codex; rows for the rest are flagged ★ New. */
  discoveredElementIds?: readonly number[];
  /** Element symbols an accepted contract still needs. */
  neededSymbols?: ReadonlySet<string>;
  onBuy?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  onSell?: (symbol: string, quantity: number, price: number, atomicNumber: number) => void;
  /** Recon / Survey probes are sold as rows of the list; omitted at ports without them. */
  probeTrade?: ProbeTradeView;
}

function MarketToolbar(props: {
  query: string;
  filter: MarketFilter;
  onQuery: (query: string) => void;
  onFilter: (filter: MarketFilter) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <SearchField
        value={props.query}
        onChange={props.onQuery}
        placeholder="Search elements"
        ariaLabel="Search market"
        inputClassName="min-h-[44px]"
      />
      <PillGroup
        ariaLabel="Filter market"
        value={props.filter}
        onChange={(next) => props.onFilter(parseMarketFilter(next))}
        options={[...MARKET_FILTER_OPTIONS]}
        className="gap-1"
        itemClassName="min-w-[44px] px-2.5"
      />
    </div>
  );
}

/** Held elements this port does not trade: a note on where to sell them instead. */
function UntradedHoldNotice({
  holdings,
}: {
  holdings: readonly { symbol: string; quantity: number }[];
}) {
  if (holdings.length === 0) return null;
  const list = holdings.map((slot) => `${slot.symbol} ×${slot.quantity}`).join(', ');
  return (
    <div role="note" className="flex flex-col items-start gap-1 text-sm">
      <StatusBadge tone="caution">Not traded here</StatusBadge>
      <p className="text-muted-foreground">
        {list}: this Spaceport does not list {holdings.length === 1 ? 'it' : 'them'}. Carry{' '}
        {holdings.length === 1 ? 'it' : 'them'} to a Spaceport that does to sell.
      </p>
    </div>
  );
}

function MarketList({
  rows,
  onSelect,
}: {
  rows: readonly MarketRow[];
  onSelect: (row: MarketRow) => void;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nothing matches.</p>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <TradeRow
          key={row.id}
          name={row.name}
          abbreviation={row.abbreviation}
          rarity={row.rarity}
          owned={row.owned}
          bid={row.bid}
          ask={row.ask}
          askVsAveragePct={row.askVsAveragePct}
          cheap={isCheapAsk(row)}
          isNew={row.isNewForCodex}
          neededForContract={row.neededForContract}
          onSelect={() => onSelect(row)}
        />
      ))}
    </div>
  );
}

/**
 * SpaceportMarketScreen — static seeded bid/ask market at the current port
 * (SPACEPORT_MARKET). Bid within [0.70x, 1.40x] base value, ask within
 * [1.10x, 1.80x], whole-integer CR, ask strictly above bid. A searchable, filterable list of
 * rows (the Recon / Survey probes first); tapping a row opens the TradeSheet, whose confirm
 * dispatches EXECUTE_TRADE (BUY_PROBE for probes). The Back to Spaceport CTA (LEAVE_MARKET →
 * SPACEPORT_WELCOME) lives in the Screen's action dock.
 */
export function SpaceportMarketScreen({
  credits,
  cargoHold,
  market,
  discoveredElementIds = [],
  neededSymbols = new Set(),
  onBuy,
  onSell,
  probeTrade,
}: SpaceportMarketScreenProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = buildMarketRows(market, cargoHold, probeTrade?.owned, {
    discoveredIds: discoveredElementIds,
    neededSymbols,
  });
  const selected = rows.find((row) => row.id === selectedId);

  const trade = (row: MarketRow, mode: TradeMode, quantity: number) => {
    setSelectedId(null);
    if (row.kind === 'probe') {
      for (let unit = 0; unit < quantity; unit++) probeTrade?.onBuy(row.tierId);
    } else if (mode === 'buy') {
      onBuy?.(row.symbol, quantity, row.ask, row.atomicNumber);
    } else if (row.bid !== null) {
      onSell?.(row.symbol, quantity, row.bid, row.atomicNumber);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <MarketToolbar query={query} filter={filter} onQuery={setQuery} onFilter={setFilter} />
      <UntradedHoldNotice holdings={untradedHoldings(market, cargoHold ?? [])} />
      <MarketList
        rows={filterMarketRows(rows, query, filter)}
        onSelect={(row) => setSelectedId(row.id)}
      />
      {selected ? (
        <TradeSheet
          key={selected.id}
          row={selected}
          credits={credits}
          onClose={() => setSelectedId(null)}
          onTrade={trade}
        />
      ) : null}
    </div>
  );
}

/** Action dock: Back to Spaceport (right-aligned on desktop by the deck's dock rules). */
export function SpaceportMarketActionDock({ onLeaveMarket }: { onLeaveMarket?: () => void }) {
  return (
    <ActionButton variant="default" className="w-full" onClick={onLeaveMarket}>
      Back to Spaceport
    </ActionButton>
  );
}
