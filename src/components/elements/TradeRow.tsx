import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { lookup } from '@/lib/records';

/** Badge tone per rarity (or category) label; unknown labels fall back to `inactive`. */
const RARITY_TONES: Readonly<Record<string, StatusTone>> = {
  common: 'inactive',
  uncommon: 'secondary',
  rare: 'outline',
  epic: 'alert',
  legendary: 'default',
  probe: 'active',
};

export interface TradeRowProps {
  /** Full name, e.g. "Iron". */
  name: string;
  /** Short symbol, e.g. "Fe". */
  abbreviation: string;
  /** Rarity (or category) label shown as a badge. */
  rarity: string;
  /** Port bid (what the port pays you); `null` when the port does not buy this. */
  bid: number | null;
  /** Port ask (what the port charges you). */
  ask: number;
  /** Units currently held on the ship. */
  owned: number;
  /** Units one Buy / Sell tap trades; shown on the buttons. */
  buyQuantity: number;
  sellQuantity: number;
  canBuy: boolean;
  canSell: boolean;
  onBuy: () => void;
  onSell: () => void;
}

function RowIdentity({
  name,
  abbreviation,
  rarity,
  owned,
}: Pick<TradeRowProps, 'name' | 'abbreviation' | 'rarity' | 'owned'>) {
  return (
    <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-40">
      <StatusBadge tone="secondary" compact className="w-10 shrink-0 justify-center">
        {abbreviation}
      </StatusBadge>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{name}</p>
        <p className="text-[11px] text-muted-foreground">Held {owned}</p>
      </div>
      <StatusBadge tone={lookup(RARITY_TONES, rarity) ?? 'inactive'} compact className="capitalize">
        {rarity}
      </StatusBadge>
    </div>
  );
}

function RowQuotes({ bid, ask }: Pick<TradeRowProps, 'bid' | 'ask'>) {
  return (
    <div className="flex items-center gap-1">
      <StatusBadge tone="secondary" compact>
        Bid {bid === null ? '—' : `${bid} CR`}
      </StatusBadge>
      <StatusBadge tone="outline" compact>
        Ask {ask} CR
      </StatusBadge>
    </div>
  );
}

function tradeLabel(verb: string, quantity: number): string {
  return quantity > 0 ? `${verb} ${quantity}` : verb;
}

function RowActions(props: TradeRowProps) {
  const { name, bid, ask, buyQuantity, sellQuantity, canBuy, canSell, onBuy, onSell } = props;
  return (
    <div className="flex items-center gap-1">
      <ActionButton
        variant="secondary"
        size="sm"
        disabled={!canBuy}
        aria-label={`Buy ${buyQuantity} ${name} @ ${ask} CR`}
        onClick={onBuy}
      >
        {tradeLabel('Buy', buyQuantity)}
      </ActionButton>
      <ActionButton
        variant="secondary"
        size="sm"
        disabled={!canSell}
        aria-label={`Sell ${sellQuantity} ${name} @ ${bid ?? 0} CR`}
        onClick={onSell}
      >
        {tradeLabel('Sell', sellQuantity)}
      </ActionButton>
    </div>
  );
}

/**
 * TradeRow — the standard buy/sell line of a market list: abbreviation, name, rarity,
 * bid, ask, then Buy and Sell, all in one row (the quotes and buttons drop under the name on
 * phones).
 */
export function TradeRow(props: TradeRowProps) {
  return (
    <div
      data-testid={`trade-row-${props.abbreviation}`}
      className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-muted/30 p-2"
    >
      <RowIdentity {...props} />
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
        <RowQuotes bid={props.bid} ask={props.ask} />
        <RowActions {...props} />
      </div>
    </div>
  );
}
