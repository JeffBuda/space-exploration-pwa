import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import { lookup } from '@/lib/records';

/** Badge tone per rarity (or category) label; unknown labels fall back to `neutral`. */
const RARITY_TONES: Readonly<Record<string, StatusTone>> = {
  common: 'neutral',
  uncommon: 'neutral',
  rare: 'neutral',
  epic: 'caution',
  legendary: 'neutral',
  probe: 'success',
};

export interface TradeRowProps {
  /** Full name, e.g. "Iron". */
  name: string;
  /** Short symbol, e.g. "Fe". */
  abbreviation: string;
  /** Rarity (or category) label shown as a badge. */
  rarity: string;
  /** Units currently held on the ship. */
  owned: number;
  /** Port bid (what the port pays you); `null` when the port does not buy this. */
  bid: number | null;
  /** Port ask (what the port charges you). */
  ask: number;
  /** Ask relative to the element's baseline, as a rounded %; omitted for probes. */
  askVsAveragePct?: number | null;
  /** The ask is in the cheap half of its range: tints the vs-average chip. */
  cheap?: boolean;
  /** Buying this would add a new element to the Codex. */
  isNew?: boolean;
  /** An accepted contract still needs this element. */
  neededForContract?: boolean;
  /** Opens the trade sheet for this row. */
  onSelect: () => void;
}

function signedPercent(pct: number): string {
  return `${pct > 0 ? '+' : ''}${formatWholeNumber(pct)}%`;
}

function RowTitle({
  name,
  owned,
  rarity,
  isNew,
  neededForContract,
  askVsAveragePct,
  cheap,
}: Pick<
  TradeRowProps,
  'name' | 'owned' | 'rarity' | 'isNew' | 'neededForContract' | 'askVsAveragePct' | 'cheap'
>) {
  return (
    <span className="flex min-w-0 flex-col items-start gap-0.5">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="truncate text-sm font-semibold text-foreground">{name}</span>
        {isNew ? (
          <StatusBadge tone="success" compact>
            ★ New
          </StatusBadge>
        ) : null}
        {neededForContract ? (
          <StatusBadge tone="action" compact>
            Contract
          </StatusBadge>
        ) : null}
      </span>
      <span className="flex flex-wrap items-center gap-x-1.5 text-label text-muted-foreground">
        <span className="capitalize">
          Held {formatWholeNumber(owned)} · {rarity}
        </span>
        {typeof askVsAveragePct === 'number' ? (
          <span className={cheap ? 'font-semibold text-success' : undefined}>
            {signedPercent(askVsAveragePct)} vs avg
          </span>
        ) : null}
      </span>
    </span>
  );
}

function RowQuotes({ bid, ask }: Pick<TradeRowProps, 'bid' | 'ask'>) {
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 text-label">
      <span className="font-semibold text-foreground">Ask {formatCredits(ask)} CR</span>
      <span className="text-muted-foreground">
        Bid {bid === null ? '—' : `${formatCredits(bid)} CR`}
      </span>
    </span>
  );
}

/**
 * TradeRow — one market line, a single tap target (>= 56 px tall): rarity-labelled symbol tile,
 * name, held count, ★ New / Contract flags, and the ask, bid and price-vs-average on the right.
 * Tapping it opens the trade sheet; the row itself never trades.
 */
export function TradeRow(props: TradeRowProps) {
  const { name, abbreviation, rarity, owned, bid, ask, onSelect } = props;
  return (
    <ActionButton
      variant="outline"
      data-row
      data-testid={`trade-row-${abbreviation}`}
      aria-label={`Trade ${name}, ${rarity}, held ${formatWholeNumber(owned)}, ask ${formatCredits(ask)} CR`}
      onClick={onSelect}
      className="h-auto min-h-14 w-full justify-between gap-3 px-3 py-2 text-left whitespace-normal lg:max-w-none"
    >
      <span className="flex min-w-0 items-center gap-2">
        <StatusBadge
          tone={lookup(RARITY_TONES, rarity) ?? 'neutral'}
          compact
          className="w-12 shrink-0 justify-center"
        >
          {abbreviation}
        </StatusBadge>
        <RowTitle
          name={name}
          owned={owned}
          rarity={rarity}
          isNew={props.isNew}
          neededForContract={props.neededForContract}
          askVsAveragePct={props.askVsAveragePct}
          cheap={props.cheap}
        />
      </span>
      <RowQuotes bid={bid} ask={ask} />
    </ActionButton>
  );
}
