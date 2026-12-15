import { X } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import type { FinancialAlertNotice, FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatLogTimestamp } from './logFormat';

function FinancialRow({ entry }: { entry: FinancialLedgerEntry }) {
  const signed =
    entry.deltaCredits > 0
      ? `+${formatWholeNumber(entry.deltaCredits)}`
      : formatWholeNumber(entry.deltaCredits);
  return (
    <div
      data-testid="financial-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-muted-foreground">
          {formatLogTimestamp(entry.timestampElapsedSeconds)}
        </span>
        <StatusBadge
          tone={entry.deltaCredits >= 0 ? 'success' : 'caution'}
          compact
          className="h-5 text-label font-bold uppercase"
        >
          {entry.kind.replace(/_/g, ' ')}
        </StatusBadge>
      </div>
      <p className="mt-1 font-medium text-foreground">
        {signed} CR · {entry.description}
      </p>
      <p className="text-label text-muted-foreground">
        Balance {formatWholeNumber(entry.balanceAfter)} CR
      </p>
    </div>
  );
}

export function FinancialLog({ entries }: { entries: readonly FinancialLedgerEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">No credit movements yet</p>;
  }
  return (
    <ScrollableList maxHeight="max-h-[300px]" className="space-y-1 pr-1">
      {[...entries].reverse().map((entry) => (
        <FinancialRow key={entry.id} entry={entry} />
      ))}
    </ScrollableList>
  );
}

function FinancialAlertCard({
  alert,
  onDismiss,
}: {
  alert: FinancialAlertNotice;
  onDismiss?: (alertId: string) => void;
}) {
  return (
    <div
      data-testid="financial-alert-entry"
      className="relative rounded-lg border-2 border-destructive bg-destructive/10 p-2 pr-12 text-xs"
    >
      <StatusBadge tone="danger" compact>
        {alert.kind.replace(/_/g, ' ')}
      </StatusBadge>
      <p className="mt-1 font-medium text-foreground">{alert.message}</p>
      <ActionButton
        variant="ghost"
        iconOnly
        className="absolute top-0 right-0 h-11 w-11"
        aria-label="Dismiss financial alert"
        onClick={() => onDismiss?.(alert.id)}
      >
        <X className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

export function FinancialAlerts({
  alerts,
  onDismiss,
}: {
  alerts: readonly FinancialAlertNotice[];
  onDismiss?: (alertId: string) => void;
}) {
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Financial alerts" className="space-y-1">
      {alerts.map((alert) => (
        <FinancialAlertCard key={alert.id} alert={alert} onDismiss={onDismiss} />
      ))}
    </section>
  );
}
