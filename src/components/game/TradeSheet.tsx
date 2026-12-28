import { useState } from 'react';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { PillGroup } from '@/components/elements/InputControls';
import { Stepper } from '@/components/elements/Stepper';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import { quoteTrade, type MarketRow, type TradeMode, type TradeQuote } from '@/lib/marketRows';

const MODE_OPTIONS = [
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
];

export interface TradeSheetProps {
  row: MarketRow;
  credits: number;
  onClose: () => void;
  onTrade: (row: MarketRow, mode: TradeMode, quantity: number) => void;
}

function describeRow(row: MarketRow): string {
  const bid = row.bid === null ? 'not bought here' : `Bid ${formatCredits(row.bid)} CR`;
  return `Ask ${formatCredits(row.ask)} CR · ${bid} · Held ${formatWholeNumber(row.owned)}`;
}

function ctaLabel(row: MarketRow, mode: TradeMode, quote: TradeQuote): string {
  const verb = mode === 'buy' ? 'Buy' : 'Sell';
  if (quote.blockedReason) return `${verb} ${row.name}`;
  return `${verb} ${formatWholeNumber(quote.quantity)} ${row.name} · ${formatCredits(quote.total)} CR`;
}

function TradeSummary({
  row,
  mode,
  quote,
}: {
  row: MarketRow;
  mode: TradeMode;
  quote: TradeQuote;
}) {
  return (
    <div className="space-y-1 text-sm">
      <p className="text-foreground">
        {quote.unitPrice === null ? '—' : `${formatCredits(quote.unitPrice)} CR each`}
      </p>
      <p className="font-semibold text-foreground">
        You&apos;ll have {formatCredits(quote.creditsAfter)} CR{mode === 'buy' ? ' left' : ''}
      </p>
      <p className="text-muted-foreground">
        Hold: {formatWholeNumber(row.owned)} → {formatWholeNumber(quote.holdAfter)}
      </p>
      {quote.blockedReason ? <p className="text-warning">{quote.blockedReason}</p> : null}
    </div>
  );
}

/**
 * TradeSheet — the centred sheet that trades one market row: Buy / Sell toggle (probes only
 * buy), a quantity stepper with Max, what the trade leaves you with, and one plain CTA.
 */
export function TradeSheet({ row, credits, onClose, onTrade }: TradeSheetProps) {
  const [mode, setMode] = useState<TradeMode>('buy');
  const [requested, setRequested] = useState(1);
  const quote = quoteTrade(row, mode, requested, credits);
  return (
    <ModalSheet
      variant="centered"
      explicitDismiss
      title={`Trade ${row.name}`}
      description={describeRow(row)}
      onOpenChange={(open) => !open && onClose()}
      primaryActionLabel={ctaLabel(row, mode, quote)}
      primaryActionDisabled={quote.blockedReason !== null}
      onPrimaryAction={() => onTrade(row, mode, quote.quantity)}
      secondaryActionLabel="Cancel"
      onSecondaryAction={onClose}
    >
      {row.bid === null ? null : (
        <PillGroup
          ariaLabel="Trade direction"
          value={mode}
          onChange={(next) => next && setMode(next === 'sell' ? 'sell' : 'buy')}
          options={MODE_OPTIONS}
        />
      )}
      <Stepper
        label="Quantity"
        value={quote.quantity}
        min={Math.min(1, quote.maxQuantity)}
        max={quote.maxQuantity}
        onChange={setRequested}
        disabled={quote.maxQuantity === 0}
      />
      <TradeSummary row={row} mode={mode} quote={quote} />
    </ModalSheet>
  );
}
