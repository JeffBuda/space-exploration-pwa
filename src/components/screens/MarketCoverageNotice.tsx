import { StatusBadge } from '@/components/elements/StatusBadge';

interface MarketCoverageNoticeProps {
  /** How many elements this port quotes. */
  listedCount: number;
  /** Held elements this port does not trade. */
  untradedSymbols: readonly string[];
}

/** What this port trades, and which held elements need another Spaceport. */
export function MarketCoverageNotice({ listedCount, untradedSymbols }: MarketCoverageNoticeProps) {
  const stuck = untradedSymbols.length > 0;
  return (
    <div className="flex flex-col gap-1.5" data-testid="market-coverage">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge compact tone="neutral">
          {listedCount} elements traded here
        </StatusBadge>
        {stuck ? (
          <StatusBadge compact tone="caution">
            {untradedSymbols.length} in hold not traded here
          </StatusBadge>
        ) : null}
      </div>
      {stuck ? (
        <p className="text-label text-muted-foreground">
          This port does not trade {untradedSymbols.join(', ')}. Travel to another Spaceport to sell{' '}
          {untradedSymbols.length === 1 ? 'it' : 'them'}.
        </p>
      ) : null}
    </div>
  );
}
