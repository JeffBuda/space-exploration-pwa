import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { CONTRACT_EXPIRED_LABEL } from '@/lib/contractView';

/** High-priority notice that temporarily takes over the help slot. */
export interface HelpBarAlert {
  message: string;
  /** Extra notices waiting behind this one. */
  moreCount?: number;
  onDismiss: () => void;
  /** `probe` renders an informational report with an icon-only X; default is a warning. */
  variant?: 'contract' | 'probe';
}

export interface HelpBarProps {
  /** Static help copy. Renders nothing when empty (and no alert is active). */
  text?: string;
  /** When set, replaces the help copy with a dismissible warning notice. */
  alert?: HelpBarAlert;
  className?: string;
}

function ProbeReportNotice({ alert, className }: { alert: HelpBarAlert; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Probe report"
      data-testid="help-bar"
      data-variant="probe"
      className={cn(
        'flex shrink-0 items-center gap-2 border-t-2 border-primary bg-primary/10 px-3 py-1.5 text-[11px] leading-snug font-medium text-foreground select-none xl:py-1',
        className
      )}
    >
      <p className="min-w-0 flex-1">{alert.message}</p>
      <ActionButton
        variant="outline"
        iconOnly
        className="h-11 w-11 shrink-0"
        aria-label="Dismiss probe report"
        onClick={alert.onDismiss}
      >
        <X className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

function HelpBarAlertNotice({ alert, className }: { alert: HelpBarAlert; className?: string }) {
  if (alert.variant === 'probe') return <ProbeReportNotice alert={alert} className={className} />;
  return (
    <div
      role="alert"
      aria-label="Contract alert"
      data-testid="help-bar"
      data-variant="alert"
      className={cn(
        'flex shrink-0 items-start gap-2 border-t-2 border-warning bg-warning-bg/70 px-3 py-1.5 text-[11px] leading-snug font-medium text-foreground select-none xl:py-1',
        className
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <StatusBadge tone="alert" compact className="h-5 text-[10px] font-bold">
          {CONTRACT_EXPIRED_LABEL}
        </StatusBadge>
        <p>
          {alert.message}
          {alert.moreCount ? ` (+${alert.moreCount} more)` : ''}
        </p>
      </div>
      <ActionButton
        variant="ghost"
        iconOnly
        className="h-11 w-11 shrink-0 self-start"
        aria-label="Dismiss contract alert"
        onClick={alert.onDismiss}
      >
        <X className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

/**
 * HelpBar — elemental read-only help strip: a small block of static text that
 * explains the current screen and what its call-to-action buttons do. An `alert`
 * temporarily replaces that copy with a dismissible high-priority warning, so
 * urgent news never needs a blocking popup or a HUD banner.
 */
export function HelpBar({ text, alert, className }: HelpBarProps) {
  if (alert) return <HelpBarAlertNotice alert={alert} className={className} />;
  if (!text) return null;
  return (
    <p
      role="note"
      aria-label="Help"
      data-testid="help-bar"
      className={cn(
        'shrink-0 border-t border-border bg-muted/40 px-3 py-1.5 text-[11px] leading-snug text-muted-foreground select-none xl:py-1',
        className
      )}
    >
      {text}
    </p>
  );
}
