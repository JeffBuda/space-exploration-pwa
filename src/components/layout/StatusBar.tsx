import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatWholeNumber } from '@/lib/formatNumber';
import { cn } from '@/lib/utils';

export interface StatusBarProps {
  /** System name (e.g., "Sol" or "Sol → Proxima" when in transit) */
  systemName: string;
  /** Integer credits */
  credits: number;
  /** Current energy */
  energy: number;
  /** Max energy */
  maxEnergy: number;
  /** Solar regen label (e.g., "+1.0 Energy/min" or "0 Energy/min while mining") */
  regenLabel?: string;
}

/**
 * StatusBar — non-fixed top status bar for the Screen shell.
 * Read-only display of system, credits, energy, and regen; no interactive actions.
 * Composes elemental StatusBadge only.
 */
export function StatusBar({
  systemName,
  credits,
  energy,
  maxEnergy,
  regenLabel = '+1.0 Energy/min',
}: StatusBarProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 border-b border-border bg-background/80 px-3 py-2',
        'pt-(--sat)'
      )}
    >
      <div className="flex w-full items-center gap-2">
        <span className="truncate text-sm font-semibold text-foreground">{systemName}</span>
      </div>
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <StatusBadge tone="neutral" compact>
            {formatWholeNumber(credits)}
          </StatusBadge>
          <span className="text-label text-muted-foreground">CR</span>
        </div>
        <div className="flex items-center gap-1">
          <StatusBadge tone="neutral" compact>
            {formatWholeNumber(energy)} / {formatWholeNumber(maxEnergy)}
          </StatusBadge>
          <span className="text-label text-muted-foreground">EN</span>
        </div>
        {regenLabel ? (
          <StatusBadge tone="neutral" compact className="shrink-0">
            {regenLabel}
          </StatusBadge>
        ) : null}
      </div>
    </div>
  );
}
